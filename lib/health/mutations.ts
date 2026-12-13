import { and, desc, eq, lt, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { bodyMetrics, foodItems, healthProfiles, type BodyMetric, type HealthProfile } from "@/lib/db/schema";
import {
  calculateHealthTargets,
  HealthCalculationError,
  pickTargets,
  profileTargetInput,
  type HealthTargets,
  type TargetCalculation,
} from "@/lib/health/calculations";
import type { ActivityLevel, HealthGoal, Sex, UnitSystem } from "@/lib/health/constants";
import { toNormalizedFoodRow } from "@/lib/health/food-import";
import { CUSTOM_FOOD_SOURCE, toFoodItemRow } from "@/lib/health/food-import-service";
import { toSearchResult, type FoodSearchResult } from "@/lib/health/food-ranking";
import {
  calorieFloorIssue,
  goalWeightIssue,
  type BodyMetricValues,
  type FieldErrors,
  type FoodItemValues,
  type OnboardingValues,
} from "@/lib/health/schemas";

// Write core for health profiles and body metrics. Every function takes the
// userId from the caller (server actions read it from the session) and scopes
// every statement to it. Validation errors that need the database surface as
// HealthMutationError("invalid", fieldErrors); missing/foreign rows as
// HealthMutationError("not_found").

export class HealthMutationError extends Error {
  constructor(
    readonly code: "not_found" | "invalid",
    message: string,
    readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
    this.name = "HealthMutationError";
  }
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

// Points HealthProfile.currentWeightKg at the latest-dated weigh-in. With no
// weigh-ins left it keeps the last known weight (targets still need one).
export async function syncCurrentWeight(executor: Executor, userId: string): Promise<number | null> {
  const [latest] = await executor
    .select({ weightKg: bodyMetrics.weightKg })
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(desc(bodyMetrics.logDate))
    .limit(1);
  if (!latest) return null;
  await executor
    .update(healthProfiles)
    .set({ currentWeightKg: latest.weightKg })
    .where(eq(healthProfiles.userId, userId));
  return latest.weightKg;
}

async function loadProfile(executor: Executor, userId: string): Promise<HealthProfile> {
  const [profile] = await executor.select().from(healthProfiles).where(eq(healthProfiles.userId, userId)).limit(1);
  if (!profile) throw new HealthMutationError("not_found", "Set up your health profile first.");
  return profile;
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

// Creates (or, on a repeated submit, updates) the profile and today's weigh-in
// in one transaction. Idempotent: the unique (userId) and (userId, logDate)
// keys mean a double submit can never add rows.
export async function saveOnboardingCore(userId: string, values: OnboardingValues, today: string): Promise<void> {
  const profileValues = {
    dateOfBirth: values.dateOfBirth,
    sex: values.sex,
    heightCm: values.heightCm as number,
    currentWeightKg: values.currentWeightKg as number,
    targetWeightKg: values.targetWeightKg as number | null,
    goal: values.goal,
    weeklyRateKg: values.weeklyRateKg as number,
    activityLevel: values.activityLevel,
    ...(pickTargets(values as unknown as HealthTargets) satisfies HealthTargets),
    targetsWeightKg: values.currentWeightKg as number,
    targetsCalculatedAt: new Date(),
  };

  await db.transaction(async (tx) => {
    await tx
      .insert(healthProfiles)
      .values({ userId, ...profileValues, onboardingCompletedAt: new Date() })
      .onConflictDoUpdate({
        target: healthProfiles.userId,
        set: {
          ...profileValues,
          onboardingCompletedAt: sql`coalesce(${healthProfiles.onboardingCompletedAt}, now())`,
        },
      });
    await tx
      .insert(bodyMetrics)
      .values({ userId, logDate: today, weightKg: values.currentWeightKg as number })
      .onConflictDoUpdate({
        target: [bodyMetrics.userId, bodyMetrics.logDate],
        set: { weightKg: values.currentWeightKg as number },
      });
    await syncCurrentWeight(tx, userId);
  });
}

// ---------------------------------------------------------------------------
// Body metrics
// ---------------------------------------------------------------------------

export type SavedBodyMetric = {
  metric: BodyMetric;
  // Signed change from the weigh-in before this date, or null for the first.
  deltaKg: number | null;
  currentWeightKg: number | null;
};

// Upserts the weigh-in for (userId, logDate): a second save on the same day
// updates that row. currentWeightKg follows whichever weigh-in is latest.
export async function saveBodyMetricCore(userId: string, values: BodyMetricValues): Promise<SavedBodyMetric> {
  const row = {
    weightKg: values.weightKg as number,
    bodyFatPct: values.bodyFatPct as number | null,
    waistCm: values.waistCm as number | null,
    chestCm: values.chestCm as number | null,
    hipCm: values.hipCm as number | null,
    notes: values.notes,
  };

  return db.transaction(async (tx) => {
    const [previous] = await tx
      .select({ weightKg: bodyMetrics.weightKg })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.userId, userId), lt(bodyMetrics.logDate, values.logDate)))
      .orderBy(desc(bodyMetrics.logDate))
      .limit(1);
    const [metric] = await tx
      .insert(bodyMetrics)
      .values({ userId, logDate: values.logDate, ...row })
      .onConflictDoUpdate({ target: [bodyMetrics.userId, bodyMetrics.logDate], set: row })
      .returning();
    const currentWeightKg = await syncCurrentWeight(tx, userId);
    return {
      metric,
      deltaKg: previous ? Math.round((metric.weightKg - previous.weightKg) * 10) / 10 : null,
      currentWeightKg,
    };
  });
}

export async function deleteBodyMetricCore(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    const deleted = await tx
      .delete(bodyMetrics)
      .where(and(eq(bodyMetrics.id, id), eq(bodyMetrics.userId, userId)))
      .returning({ id: bodyMetrics.id });
    if (deleted.length === 0) throw new HealthMutationError("not_found", "That weigh-in no longer exists.");
    await syncCurrentWeight(tx, userId);
  });
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

export type HealthSettingsUpdate =
  | { section: "profile"; values: { dateOfBirth: string; sex: Sex; heightCm: number } }
  | { section: "goal"; values: { goal: HealthGoal; targetWeightKg: number | null; weeklyRateKg: number } }
  | { section: "activity"; values: { activityLevel: ActivityLevel } }
  | { section: "targets"; values: HealthTargets }
  | { section: "units"; values: { unitSystem: UnitSystem } };

// Saves one settings section. Never touches targets except the "targets"
// section itself: changing goal, weight or activity only enables the
// Recalculate preview.
export async function updateHealthSettingsCore(userId: string, update: HealthSettingsUpdate): Promise<void> {
  const profile = await loadProfile(db, userId);

  if (update.section === "goal") {
    const issue = goalWeightIssue(update.values.goal, profile.currentWeightKg, update.values.targetWeightKg);
    if (issue) throw new HealthMutationError("invalid", issue, { targetWeightKg: issue });
  }
  if (update.section === "targets") {
    const issue = calorieFloorIssue(update.values.calorieTarget, profile.sex as Sex);
    if (issue) throw new HealthMutationError("invalid", issue, { calorieTarget: issue });
  }

  await db
    .update(healthProfiles)
    .set(update.section === "targets" ? pickTargets(update.values) : update.values)
    .where(eq(healthProfiles.userId, userId));
}

// Replaces every target with freshly calculated values and records the weight
// they were based on. Only ever called after the user confirms a preview.
export async function applyRecalculatedTargetsCore(userId: string, today: string): Promise<TargetCalculation> {
  const profile = await loadProfile(db, userId);
  let result: TargetCalculation;
  try {
    result = calculateHealthTargets(profileTargetInput(profile), today);
  } catch (error) {
    if (error instanceof HealthCalculationError) throw new HealthMutationError("invalid", error.message);
    throw error;
  }
  await db
    .update(healthProfiles)
    .set({ ...pickTargets(result), targetsWeightKg: result.weightKg, targetsCalculatedAt: new Date() })
    .where(eq(healthProfiles.userId, userId));
  return result;
}

// ---------------------------------------------------------------------------
// Custom foods (spec 4)
// ---------------------------------------------------------------------------

// Creates one of the user's own foods. ownerUserId always comes from the
// caller, never the form. A second food with the same name and brand hits the
// per-owner unique index and is reported on the name field.
export async function createCustomFoodCore(userId: string, values: FoodItemValues): Promise<FoodSearchResult> {
  const row = toNormalizedFoodRow(0, values, false);
  const [created] = await db
    .insert(foodItems)
    .values({ ...toFoodItemRow(row, userId), source: CUSTOM_FOOD_SOURCE, sourceRef: null })
    .onConflictDoNothing()
    .returning();
  if (!created) {
    const message = `You already have a food called "${row.name}"${row.brand ? ` (${row.brand})` : ""}.`;
    throw new HealthMutationError("invalid", message, { name: message });
  }
  return toSearchResult({
    ...created,
    category: row.category,
    baseUnit: row.baseUnit,
    isCustom: true,
  });
}
