import { createId } from "@paralleldrive/cuid2";
import { and, asc, count, desc, eq, inArray, isNull, lt, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  activityLogs,
  bodyMetrics,
  foodEntries,
  foodItems,
  healthProfiles,
  mealLogs,
  waterLogs,
  type ActivityLog,
  type BodyMetric,
  type FoodEntry,
  type FoodItem,
  type HealthProfile,
  type WaterLog,
} from "@/lib/db/schema";
import {
  autoCaloriesBurned,
  calculateHealthTargets,
  HealthCalculationError,
  pickTargets,
  profileTargetInput,
  resolveBurnWeight,
  type BurnWeight,
  type HealthTargets,
  type TargetCalculation,
} from "@/lib/health/calculations";
import {
  HEALTH_LIMITS,
  type ActivityLevel,
  type ActivityType,
  type FoodBaseUnit,
  type Intensity,
  type FoodEntryUnit,
  type HealthGoal,
  type MealType,
  type Sex,
  type UnitSystem,
} from "@/lib/health/constants";
import { planStepMerge, toActivityEntryRow } from "@/lib/health/activity";
import { toNormalizedFoodRow } from "@/lib/health/food-import";
import { CUSTOM_FOOD_SOURCE, toFoodItemRow } from "@/lib/health/food-import-service";
import { toSearchResult, type FoodSearchResult } from "@/lib/health/food-ranking";
import { toFoodResult } from "@/lib/health/food-search";
import { pickNutrients, type Nutrients } from "@/lib/health/nutrients";
import { entryFoodKey, type QuickEntry } from "@/lib/health/quick-food";
import { openMetric, openNotes, openProfile, sealMetric, sealNotes, sealProfile, ACTIVITY, MEAL, METRIC } from "@/lib/health/sealing";
import { userCipher, type FieldCipher } from "@/lib/security/cipher";
import {
  computeEntrySnapshot,
  isDuplicateSubmission,
  rescaleSnapshot,
  type CatalogFood,
  type EntrySnapshot,
} from "@/lib/health/nutrition";
import {
  goalWeightIssue,
  type ActivityLogValues,
  type WaterLogValues,
  type BodyMetricValues,
  type UpdateFoodEntryValues,
  type FoodEntryValues,
  type FoodItemValues,
  type MealLogValues,
  type OnboardingValues,
  type RepeatMealsValues,
  type UpdateWaterValues,
} from "@/lib/health/validation";
import { formatIsoDate } from "@/lib/health/dates";
import type {
  DeletedActivity,
  DeletedEntryMeal,
  DeletedEntrySnapshot,
  DeletedWater,
  UndoPayload,
} from "@/lib/health/undo-token";
import { isDuplicateWaterAdd } from "@/lib/health/water";
import { fieldError, HealthValidationError } from "@/lib/health/errors";
import {
  assertActivityConsistency,
  assertEntryQuantity,
  assertFoodVisible,
  assertNotFutureDate,
  assertProfileComplete,
  assertSafeCalorieTarget,
  assertWaterDailyCap,
  REMOVED_FOOD_MESSAGE,
} from "@/lib/health/rules";

// Write core for the health module. Every function takes the userId from the
// caller (server actions read it from the session, never the form) and scopes
// every statement to it. Inputs arrive already parsed by lib/health/validation;
// the business rules in lib/health/rules run here, before any insert or
// update. Every failure is a HealthValidationError: "invalid" for a broken
// rule, "not_found" for a missing or foreign row, "limit" for a safety cap.

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Executor = typeof db | Tx;

// Points HealthProfile.currentWeightKg at the latest-dated weigh-in. With no
// weigh-ins left it keeps the last known weight (targets still need one).
export async function syncCurrentWeight(executor: Executor, userId: string): Promise<number | null> {
  const [latest] = await executor
    .select({ weightKg: bodyMetrics.weightKg, weightKgEnc: bodyMetrics.weightKgEnc })
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(desc(bodyMetrics.logDate))
    .limit(1);
  if (!latest) return null;
  const cipher = await userCipher(userId);
  const weightKg = openMetric(cipher, { ...latest, bodyFatPct: null, bodyFatPctEnc: null, waistCm: null, waistCmEnc: null, chestCm: null, chestCmEnc: null, hipCm: null, hipCmEnc: null, notes: null, notesEnc: null }).weightKg;
  await executor
    .update(healthProfiles)
    .set({ currentWeightKg: weightKg, ...sealProfile(cipher, { currentWeightKg: weightKg }) })
    .where(eq(healthProfiles.userId, userId));
  return weightKg;
}

async function loadProfile(executor: Executor, userId: string): Promise<HealthProfile> {
  const [profile] = await executor.select().from(healthProfiles).where(eq(healthProfiles.userId, userId)).limit(1);
  if (!profile) throw new HealthValidationError("not_found", "Set up your health profile first.");
  return openProfile(await userCipher(userId), profile);
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

// Creates (or, on a repeated submit, updates) the profile and today's weigh-in
// in one transaction. Idempotent: the unique (userId) and (userId, logDate)
// keys mean a double submit can never add rows.
export async function saveOnboardingCore(userId: string, values: OnboardingValues, today: string): Promise<void> {
  assertSafeCalorieTarget(values.sex, values.calorieTarget as number);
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

  const cipher = await userCipher(userId);
  const sealed = sealProfile(cipher, profileValues);
  await db.transaction(async (tx) => {
    await tx
      .insert(healthProfiles)
      .values({ userId, ...profileValues, ...sealed, onboardingCompletedAt: new Date() })
      .onConflictDoUpdate({
        target: healthProfiles.userId,
        set: {
          ...profileValues,
          ...sealed,
          onboardingCompletedAt: sql`coalesce(${healthProfiles.onboardingCompletedAt}, now())`,
        },
      });
    await tx
      .insert(bodyMetrics)
      .values({ userId, logDate: today, weightKg: values.currentWeightKg as number, ...sealMetric(cipher, { weightKg: values.currentWeightKg as number }) })
      .onConflictDoUpdate({
        target: [bodyMetrics.userId, bodyMetrics.logDate],
        set: { weightKg: values.currentWeightKg as number, ...sealMetric(cipher, { weightKg: values.currentWeightKg as number }) },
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
// `loggedAt` is when it was taken (lib/health/log-time.ts); null means now.
// Re-saving a day without a time keeps the one it has.
export async function saveBodyMetricCore(
  userId: string,
  values: BodyMetricValues,
  loggedAt: Date | null = null,
): Promise<SavedBodyMetric> {
  const row = {
    weightKg: values.weightKg as number,
    bodyFatPct: values.bodyFatPct as number | null,
    waistCm: values.waistCm as number | null,
    chestCm: values.chestCm as number | null,
    hipCm: values.hipCm as number | null,
    notes: values.notes,
  };
  const cipher = await userCipher(userId);
  const sealedRow = { ...row, ...sealMetric(cipher, row) };

  return db.transaction(async (tx) => {
    const [previous] = await tx
      .select({ weightKg: bodyMetrics.weightKg, weightKgEnc: bodyMetrics.weightKgEnc })
      .from(bodyMetrics)
      .where(and(eq(bodyMetrics.userId, userId), lt(bodyMetrics.logDate, values.logDate)))
      .orderBy(desc(bodyMetrics.logDate))
      .limit(1);
    const [metric] = await tx
      .insert(bodyMetrics)
      .values({ userId, logDate: values.logDate, ...sealedRow, loggedAt: loggedAt ?? sql`now()` })
      .onConflictDoUpdate({
        target: [bodyMetrics.userId, bodyMetrics.logDate],
        set: values.time && loggedAt ? { ...sealedRow, loggedAt } : sealedRow,
      })
      .returning();
    const currentWeightKg = await syncCurrentWeight(tx, userId);
    const previousKg = previous ? (cipher.openNumber(METRIC, "weightKg", previous.weightKgEnc, previous.weightKg) ?? previous.weightKg) : null;
    return {
      metric: openMetric(cipher, metric),
      deltaKg: previousKg !== null ? Math.round((row.weightKg - previousKg) * 10) / 10 : null,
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
    if (deleted.length === 0) throw new HealthValidationError("not_found", "That weigh-in no longer exists.");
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
    if (issue) throw fieldError("invalid", "targetWeightKg", issue);
  }
  if (update.section === "targets") assertSafeCalorieTarget(profile.sex as Sex, update.values.calorieTarget);

  const values = update.section === "targets" ? pickTargets(update.values) : update.values;
  const sealed = update.section === "profile" || update.section === "goal" ? sealProfile(await userCipher(userId), update.values) : {};
  await db
    .update(healthProfiles)
    .set({ ...values, ...sealed })
    .where(eq(healthProfiles.userId, userId));
}

// Replaces every target with freshly calculated values and records the weight
// they were based on. Only ever called after the user confirms a preview.
export async function applyRecalculatedTargetsCore(userId: string, today: string): Promise<TargetCalculation> {
  const profile = await loadProfile(db, userId);
  assertProfileComplete(profile);
  let result: TargetCalculation;
  try {
    result = calculateHealthTargets(profileTargetInput(profile), today);
  } catch (error) {
    if (error instanceof HealthCalculationError) throw new HealthValidationError("invalid", error.message);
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
  return toSearchResult(toFoodResult(await insertCustomFood(db, userId, values)));
}

async function insertCustomFood(executor: Executor, userId: string, values: FoodItemValues): Promise<FoodItem> {
  const row = toNormalizedFoodRow(0, values, false);
  const [created] = await executor
    .insert(foodItems)
    .values({ ...toFoodItemRow(row, userId), source: CUSTOM_FOOD_SOURCE, sourceRef: null })
    .onConflictDoNothing()
    .returning();
  if (!created) {
    const message = `You already have a food called "${row.name}"${row.brand ? ` (${row.brand})` : ""}.`;
    throw fieldError("conflict", "name", message);
  }
  return created;
}

const UNIQUE_VIOLATION = "23505";

function isUniqueViolation(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } } | null;
  return err?.code === UNIQUE_VIOLATION || err?.cause?.code === UNIQUE_VIOLATION;
}

// The food behind `foodItemId` if this user may see it: a catalog food or one
// of their own. Another user's custom food is reported as missing.
async function loadVisibleFood(userId: string, foodItemId: string): Promise<FoodItem> {
  const [food] = await db
    .select()
    .from(foodItems)
    .where(and(eq(foodItems.id, foodItemId), or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId))))
    .limit(1);
  if (!food) throw new HealthValidationError("not_found", "That food no longer exists.");
  return food;
}

// Corrects a food's name, category, servings and nutrients. Catalog foods are
// shared, so the change applies to every user; a custom food only to its
// owner. Past entries keep their snapshot and don't change. The row is marked
// edited (editedAt), so a later import never overwrites the correction.
// id, owner, source and verified flag can't be changed here.
export async function updateFoodCore(userId: string, foodItemId: string, values: FoodItemValues): Promise<FoodSearchResult> {
  const existing = await loadVisibleFood(userId, foodItemId);
  const row = toNormalizedFoodRow(0, values, existing.isVerified);
  // Pulled out so they're never written: identity, owner and provenance.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { id, ownerUserId, source, sourceRef, isVerified, ...fields } = toFoodItemRow(row, existing.ownerUserId);
  let updated: FoodItem | undefined;
  try {
    [updated] = await db
      .update(foodItems)
      .set({ ...fields, editedAt: new Date(), editedByUserId: userId })
      // Re-checked in the statement: a catalog food, or this user's own.
      .where(and(eq(foodItems.id, existing.id), or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId))))
      .returning();
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const message = `Another ${existing.ownerUserId ? "of your foods" : "catalog food"} is already called "${row.name}"${row.brand ? ` (${row.brand})` : ""}.`;
    throw fieldError("conflict", "name", message);
  }
  if (!updated) throw new HealthValidationError("not_found", "That food no longer exists.");
  return toSearchResult(toFoodResult(updated));
}

// Deletes one of the user's own foods. Catalog foods can't be deleted here.
// Entries that used it keep their name and nutrient snapshot (the foreign key
// is ON DELETE SET NULL), so past days don't change.
export async function deleteCustomFoodCore(userId: string, foodItemId: string): Promise<void> {
  const deleted = await db
    .delete(foodItems)
    .where(and(eq(foodItems.id, foodItemId), eq(foodItems.ownerUserId, userId)))
    .returning({ id: foodItems.id });
  if (deleted.length === 0) throw new HealthValidationError("not_found", "That food no longer exists.");
}

// ---------------------------------------------------------------------------
// Meal logs and food entries (spec 5)
// ---------------------------------------------------------------------------
//
// Every nutrient stored on a FoodEntry is computed here, from the catalog row,
// by computeEntrySnapshot. The request carries food ids, quantities and units
// only, except for quick-added foods, which bring their own per-100 values. Each write is one transaction: a failed entry rolls back its meal.
// Meal writes for one user also take a transaction-scoped advisory lock, so a
// double-clicked Save can't race past the duplicate check.

const entryError = (message: string) => fieldError("invalid", "entries", message);

async function lockUserMeals(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`health-meal:${userId}`}))`);
}

// What an entry needs from its food: a catalog row, or a quick-added food
// (id null), which has no row.
type LoggableFood = Nutrients & Pick<FoodItem, "name" | "brand" | "baseUnit" | "servingSizeG"> & { id: string | null };

function quickAsLoggable(values: FoodItemValues): LoggableFood {
  return {
    ...pickNutrients(values),
    id: null,
    name: values.name,
    brand: values.brand,
    baseUnit: values.baseUnit,
    servingSizeG: values.servingSizeG,
  };
}

function toCatalogFood(food: LoggableFood): CatalogFood {
  return { ...pickNutrients(food), baseUnit: food.baseUnit as FoodBaseUnit, servingSizeG: food.servingSizeG };
}

// The foods behind `ids` that this user may log: the global catalog and their
// own custom foods. Another user's custom food is treated as missing.
async function loadVisibleFoods(executor: Executor, userId: string, ids: string[]): Promise<Map<string, FoodItem>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await executor
    .select()
    .from(foodItems)
    .where(and(inArray(foodItems.id, unique), or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId))));
  return new Map(rows.map((row) => [row.id, row]));
}

// Unit and quantity are checked as rules first, so the message names the
// food; computeEntrySnapshot then scales and applies the nutrient sanity rule.
function snapshotFor(food: LoggableFood, quantity: number, unit: FoodEntryUnit): EntrySnapshot {
  const catalogFood = toCatalogFood(food);
  assertEntryQuantity(quantity, unit, catalogFood, { label: food.name });
  const result = computeEntrySnapshot(catalogFood, quantity, unit);
  if (!result.ok) throw entryError(`${food.name}: ${result.message}`);
  if (result.warnings.length > 0) {
    console.warn(`[health] clamped nutrients for food ${food.id ?? "(quick add)"}: ${result.warnings.join("; ")}`);
  }
  return result.snapshot;
}

function snapshotOf(entry: FoodEntry): EntrySnapshot {
  return { ...pickNutrients(entry), quantityInBase: entry.quantityInBase };
}

function newEntryRow(userId: string, mealLogId: string, food: LoggableFood, quantity: number, unit: FoodEntryUnit) {
  return {
    id: createId(),
    userId,
    mealLogId,
    foodItemId: food.id,
    foodName: food.name,
    brand: food.brand,
    quantity,
    unit,
    ...snapshotFor(food, quantity, unit),
  };
}

// `quickEntries` are the new entries of quick-added foods, so the composer can
// offer to keep those foods (saveQuickFoodCore).
export type SavedMeal = { mealLogId: string; entryCount: number; duplicate: boolean; quickEntries: QuickEntry[] };

// A meal of the same date and type with the same rows, created within the
// duplicate window, if one exists.
async function findDuplicateMeal(tx: Tx, userId: string, values: MealLogValues): Promise<{ mealLogId: string; quickEntries: QuickEntry[] } | null> {
  const recent = await tx
    .select({ id: mealLogs.id, createdAt: mealLogs.createdAt, now: sql<Date>`now()`.mapWith((value) => new Date(value)) })
    .from(mealLogs)
    .where(
      and(
        eq(mealLogs.userId, userId),
        eq(mealLogs.logDate, values.logDate),
        eq(mealLogs.mealType, values.mealType),
        sql`${mealLogs.createdAt} > now() - make_interval(secs => ${HEALTH_LIMITS.nutrition.duplicateWindowMs / 1000})`,
      ),
    );
  if (recent.length === 0) return null;

  const entries = await tx
    .select({
      id: foodEntries.id,
      mealLogId: foodEntries.mealLogId,
      foodItemId: foodEntries.foodItemId,
      foodName: foodEntries.foodName,
      quantity: foodEntries.quantity,
      unit: foodEntries.unit,
    })
    .from(foodEntries)
    .where(inArray(foodEntries.mealLogId, recent.map((meal) => meal.id)));

  const incoming = values.entries.map((row) => ({
    foodItemId: entryFoodKey({ foodItemId: row.foodItemId, foodName: row.quickFood?.name }),
    quantity: row.quantity as number,
    unit: row.unit,
  }));
  for (const meal of recent) {
    const ofMeal = entries.filter((entry) => entry.mealLogId === meal.id);
    const existing = ofMeal
      .map((entry) => ({ foodItemId: entryFoodKey(entry), quantity: entry.quantity, unit: entry.unit as FoodEntryUnit }));
    if (isDuplicateSubmission({ createdAt: meal.createdAt, entries: existing }, incoming, meal.now)) {
      // A retry still gets to keep its quick foods.
      const unsaved = ofMeal.filter((entry) => entry.foodItemId === null);
      const quickEntries: QuickEntry[] = [];
      for (const row of values.entries) {
        if (!row.quickFood || !row.rowId) continue;
        const key = entryFoodKey({ foodName: row.quickFood.name });
        const index = unsaved.findIndex((entry) => entryFoodKey(entry) === key);
        if (index >= 0) quickEntries.push({ rowId: row.rowId, entryId: unsaved.splice(index, 1)[0].id });
      }
      return { mealLogId: meal.id, quickEntries };
    }
  }
  return null;
}

// Logs one meal and its entries atomically. Submitting the identical meal
// again within 10 seconds returns the first one instead of a copy.
// `loggedAt` is when it was eaten (lib/health/log-time.ts); null means now.
export async function createMealLogCore(
  userId: string,
  values: MealLogValues,
  loggedAt: Date | null = null,
): Promise<SavedMeal> {
  const foodIds = values.entries.map((row) => row.foodItemId).filter((id): id is string => Boolean(id));
  if (values.entries.some((row) => !row.foodItemId && !row.quickFood)) throw entryError("Pick a food for every row.");

  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const duplicate = await findDuplicateMeal(tx, userId, values);
    if (duplicate) return { ...duplicate, entryCount: values.entries.length, duplicate: true };

    const foods = await loadVisibleFoods(tx, userId, foodIds);
    // Compute every snapshot before writing anything.
    const mealLogId = createId();
    const quickEntries: QuickEntry[] = [];
    const rows = values.entries.map((row) => newRowFor(userId, mealLogId, row, foods, quickEntries));

    await tx
      .insert(mealLogs)
      .values({
        id: mealLogId,
        userId,
        logDate: values.logDate,
        mealType: values.mealType,
        notes: values.notes,
        notesEnc: sealNotes(await userCipher(userId), MEAL, values.notes),
        loggedAt: loggedAt ?? sql`now()`,
      });
    await tx.insert(foodEntries).values(rows);
    return { mealLogId, entryCount: rows.length, duplicate: false, quickEntries };
  });
}

// The entry for a row that isn't saved yet: a catalog food the user may see,
// or a quick-added one, whose new entry id is noted in `quickEntries`.
function newRowFor(
  userId: string,
  mealLogId: string,
  row: FoodEntryValues,
  foods: Map<string, FoodItem>,
  quickEntries: QuickEntry[],
) {
  const quantity = row.quantity as number;
  if (row.quickFood) {
    const entry = newEntryRow(userId, mealLogId, quickAsLoggable(row.quickFood), quantity, row.unit);
    if (row.rowId) quickEntries.push({ rowId: row.rowId, entryId: entry.id });
    return entry;
  }
  const food = row.foodItemId ? foods.get(row.foodItemId) : undefined;
  assertFoodVisible(food, userId);
  return newEntryRow(userId, mealLogId, food, quantity, row.unit);
}

// Edits a meal: date, type, notes and its rows. Rows are matched by entry id.
// Changed rows are recomputed, new rows inserted, missing rows deleted, and
// untouched rows keep their snapshot exactly. `loggedAt` undefined keeps the
// meal's time; null sets it to now.
export async function updateMealLogCore(
  userId: string,
  values: MealLogValues,
  loggedAt?: Date | null,
): Promise<SavedMeal> {
  const mealLogId = values.mealLogId;
  if (!mealLogId) throw new HealthValidationError("not_found", "That meal no longer exists.");

  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const [meal] = await tx
      .select({ id: mealLogs.id })
      .from(mealLogs)
      .where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)))
      .limit(1);
    if (!meal) throw new HealthValidationError("not_found", "That meal no longer exists.");

    const existing = await tx
      .select()
      .from(foodEntries)
      .where(and(eq(foodEntries.mealLogId, mealLogId), eq(foodEntries.userId, userId)));
    const byId = new Map(existing.map((entry) => [entry.id, entry]));

    const foods = await loadVisibleFoods(
      tx,
      userId,
      values.entries.map((row) => row.foodItemId).filter((id): id is string => Boolean(id)),
    );

    const updates: { id: string; set: Record<string, unknown> }[] = [];
    const inserts: ReturnType<typeof newEntryRow>[] = [];
    const quickEntries: QuickEntry[] = [];
    const kept = new Set<string>();

    for (const row of values.entries) {
      const quantity = row.quantity as number;
      if (row.entryId) {
        const current = byId.get(row.entryId);
        if (!current) throw entryError("One of these entries was deleted elsewhere. Reload and try again.");
        kept.add(current.id);
        const set = changedEntry(current, row, quantity, foods);
        if (set) updates.push({ id: current.id, set });
      } else {
        inserts.push(newRowFor(userId, mealLogId, row, foods, quickEntries));
      }
    }

    await tx
      .update(mealLogs)
      .set({
        logDate: values.logDate,
        mealType: values.mealType,
        notes: values.notes,
        notesEnc: sealNotes(await userCipher(userId), MEAL, values.notes),
        ...(loggedAt === undefined ? {} : { loggedAt: loggedAt ?? sql`now()` }),
      })
      .where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)));
    for (const update of updates) {
      await tx.update(foodEntries).set(update.set).where(and(eq(foodEntries.id, update.id), eq(foodEntries.userId, userId)));
    }
    const removed = existing.filter((entry) => !kept.has(entry.id)).map((entry) => entry.id);
    if (removed.length > 0) await tx.delete(foodEntries).where(and(inArray(foodEntries.id, removed), eq(foodEntries.userId, userId)));
    if (inserts.length > 0) await tx.insert(foodEntries).values(inserts);

    return { mealLogId, entryCount: values.entries.length, duplicate: false, quickEntries };
  });
}

// The new columns for an existing entry, or null when nothing changed.
function changedEntry(
  current: FoodEntry,
  row: FoodEntryValues,
  quantity: number,
  foods: Map<string, FoodItem>,
): Record<string, unknown> | null {
  const foodItemId = row.foodItemId ?? current.foodItemId;
  const sameFood = foodItemId === current.foodItemId;
  if (sameFood && quantity === current.quantity && row.unit === current.unit) return null;

  const food = foodItemId ? foods.get(foodItemId) : undefined;
  if (food) {
    return {
      foodItemId: food.id,
      foodName: food.name,
      brand: food.brand,
      quantity,
      unit: row.unit,
      ...snapshotFor(food, quantity, row.unit),
    };
  }
  if (!sameFood) throw entryError(REMOVED_FOOD_MESSAGE);
  return { quantity, unit: row.unit, ...rescaleRemoved(current, quantity, row.unit) };
}

// An entry with no catalog food (removed, or quick-added) can't be recomputed: scale its stored
// snapshot by the quantity ratio. The unit can't change (no serving size).
function rescaleRemoved(current: FoodEntry, quantity: number, unit: FoodEntryUnit): EntrySnapshot {
  if (unit !== current.unit) {
    throw entryError(`${current.foodName} isn't in your foods, so only its quantity can change.`);
  }
  const result = rescaleSnapshot(snapshotOf(current), (current.quantityInBase * quantity) / current.quantity);
  if ("ok" in result) throw entryError(`${current.foodName}: ${result.message}`);
  return result;
}

export async function deleteMealLogCore(userId: string, mealLogId: string): Promise<void> {
  const deleted = await db
    .delete(mealLogs)
    .where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)))
    .returning({ id: mealLogs.id });
  if (deleted.length === 0) throw new HealthValidationError("not_found", "That meal no longer exists.");
}

// The meal of `mealType` on `logDate` to move or restore an entry into: the
// earliest one, or a new one.
async function mealFor(tx: Tx, userId: string, logDate: string, mealType: MealType, notes: string | null = null) {
  const [found] = await tx
    .select({ id: mealLogs.id })
    .from(mealLogs)
    .where(and(eq(mealLogs.userId, userId), eq(mealLogs.logDate, logDate), eq(mealLogs.mealType, mealType)))
    .orderBy(asc(mealLogs.createdAt))
    .limit(1);
  if (found) return found.id;
  const [created] = await tx.insert(mealLogs).values({ userId, logDate, mealType, notes, notesEnc: sealNotes(await userCipher(userId), MEAL, notes) }).returning({ id: mealLogs.id });
  return created.id;
}

// A meal with no entries left is deleted (it owns nothing else).
async function deleteMealIfEmpty(tx: Tx, userId: string, mealLogId: string): Promise<boolean> {
  const [{ remaining }] = await tx
    .select({ remaining: count() })
    .from(foodEntries)
    .where(eq(foodEntries.mealLogId, mealLogId));
  if (remaining > 0) return false;
  await tx.delete(mealLogs).where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)));
  return true;
}

async function loadOwnedEntry(tx: Tx, userId: string, entryId: string) {
  const [row] = await tx
    .select({ entry: foodEntries, meal: mealLogs })
    .from(foodEntries)
    .innerJoin(mealLogs, eq(foodEntries.mealLogId, mealLogs.id))
    .where(and(eq(foodEntries.id, entryId), eq(foodEntries.userId, userId), eq(mealLogs.userId, userId)))
    .limit(1);
  if (!row) throw new HealthValidationError("not_found", "That entry no longer exists.");
  return { ...row, meal: openNotes(await userCipher(userId), MEAL, row.meal) };
}

// Adds one food to an existing meal. The same food, quantity and unit added
// to the same meal again within 10 seconds is ignored.
export async function createFoodEntryCore(
  userId: string,
  mealLogId: string,
  values: { foodItemId: string; quantity: number; unit: FoodEntryUnit },
): Promise<{ entryId: string; duplicate: boolean }> {
  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const [meal] = await tx
      .select({ id: mealLogs.id })
      .from(mealLogs)
      .where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)))
      .limit(1);
    if (!meal) throw new HealthValidationError("not_found", "That meal no longer exists.");

    const [same] = await tx
      .select({ id: foodEntries.id })
      .from(foodEntries)
      .where(
        and(
          eq(foodEntries.mealLogId, mealLogId),
          eq(foodEntries.foodItemId, values.foodItemId),
          eq(foodEntries.quantity, values.quantity),
          eq(foodEntries.unit, values.unit),
          sql`${foodEntries.createdAt} > now() - make_interval(secs => ${HEALTH_LIMITS.nutrition.duplicateWindowMs / 1000})`,
        ),
      )
      .limit(1);
    if (same) return { entryId: same.id, duplicate: true };

    const food = (await loadVisibleFoods(tx, userId, [values.foodItemId])).get(values.foodItemId);
    assertFoodVisible(food, userId);
    const [created] = await tx
      .insert(foodEntries)
      .values(newEntryRow(userId, mealLogId, food, values.quantity, values.unit))
      .returning({ id: foodEntries.id });
    return { entryId: created.id, duplicate: false };
  });
}

// Keeps a quick-added food: creates it as one of the user's own foods and
// links the entry it was logged with, in one transaction. The food may have
// been renamed in the prompt, so the entry takes its name. The entry's
// nutrients stay as logged.
export async function saveQuickFoodCore(userId: string, entryId: string, values: FoodItemValues): Promise<FoodSearchResult> {
  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const { entry } = await loadOwnedEntry(tx, userId, entryId);
    if (entry.foodItemId) throw new HealthValidationError("conflict", "This food is already saved.");
    const food = await insertCustomFood(tx, userId, values);
    await tx
      .update(foodEntries)
      .set({ foodItemId: food.id, foodName: food.name, brand: food.brand })
      .where(and(eq(foodEntries.id, entry.id), eq(foodEntries.userId, userId)));
    return toSearchResult(toFoodResult(food));
  });
}

export type UpdatedEntry = { entryId: string; mealLogId: string; movedFromDeletedMeal: boolean };

// The row editor: new quantity/unit (snapshot recomputed from the catalog, or
// rescaled when the food is gone) and, when the meal type changes, a move to
// that day's meal of that type. A meal left empty by the move is deleted.
export async function updateFoodEntryCore(userId: string, values: UpdateFoodEntryValues): Promise<UpdatedEntry> {
  const quantity = values.quantity as number;
  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const { entry, meal } = await loadOwnedEntry(tx, userId, values.entryId);

    const food = entry.foodItemId ? (await loadVisibleFoods(tx, userId, [entry.foodItemId])).get(entry.foodItemId) : undefined;
    const snapshot = food ? snapshotFor(food, quantity, values.unit) : rescaleRemoved(entry, quantity, values.unit);

    let mealLogId = meal.id;
    if (values.mealType !== meal.mealType) mealLogId = await mealFor(tx, userId, meal.logDate, values.mealType);

    await tx
      .update(foodEntries)
      .set({
        quantity,
        unit: values.unit,
        mealLogId,
        ...(food ? { foodName: food.name, brand: food.brand } : {}),
        ...snapshot,
      })
      .where(and(eq(foodEntries.id, entry.id), eq(foodEntries.userId, userId)));

    const movedFromDeletedMeal = mealLogId !== meal.id ? await deleteMealIfEmpty(tx, userId, meal.id) : false;
    return { entryId: entry.id, mealLogId, movedFromDeletedMeal };
  });
}

export type DeletedEntry = {
  entry: DeletedEntrySnapshot;
  meal: DeletedEntryMeal;
  mealDeleted: boolean;
};

// Deletes one entry and, if it was the last, its meal. Returns the exact
// snapshot so the caller can offer an undo.
export async function deleteFoodEntryCore(userId: string, entryId: string): Promise<DeletedEntry> {
  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const { entry, meal } = await loadOwnedEntry(tx, userId, entryId);
    await tx.delete(foodEntries).where(and(eq(foodEntries.id, entry.id), eq(foodEntries.userId, userId)));
    const mealDeleted = await deleteMealIfEmpty(tx, userId, meal.id);
    return {
      entry: {
        ...pickNutrients(entry),
        id: entry.id,
        foodItemId: entry.foodItemId,
        foodName: entry.foodName,
        brand: entry.brand,
        quantity: entry.quantity,
        unit: entry.unit as FoodEntryUnit,
        quantityInBase: entry.quantityInBase,
        createdAt: entry.createdAt.toISOString(),
      },
      meal: { id: meal.id, logDate: meal.logDate, mealType: meal.mealType as MealType, notes: meal.notes },
      mealDeleted,
    };
  });
}

// Re-inserts a deleted entry from a verified undo payload, with its original
// id and timestamp (so a second undo does nothing). Its meal is re-created if
// the delete removed it.
export async function restoreFoodEntryCore(userId: string, payload: UndoPayload): Promise<{ mealLogId: string }> {
  const { entry, meal } = payload;
  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const [original] = await tx
      .select({ id: mealLogs.id })
      .from(mealLogs)
      .where(and(eq(mealLogs.id, meal.id), eq(mealLogs.userId, userId)))
      .limit(1);
    let mealLogId = original?.id;
    if (!mealLogId) {
      const [recreated] = await tx
        .insert(mealLogs)
        .values({ id: meal.id, userId, logDate: meal.logDate, mealType: meal.mealType, notes: meal.notes, notesEnc: sealNotes(await userCipher(userId), MEAL, meal.notes) })
        .onConflictDoNothing()
        .returning({ id: mealLogs.id });
      mealLogId = recreated?.id ?? (await mealFor(tx, userId, meal.logDate, meal.mealType, meal.notes));
    }

    // The food may have left the catalog since; keep the snapshot either way.
    const foodItemId =
      entry.foodItemId && (await loadVisibleFoods(tx, userId, [entry.foodItemId])).has(entry.foodItemId)
        ? entry.foodItemId
        : null;
    const nutrients = pickNutrients(entry);

    await tx
      .insert(foodEntries)
      .values({
        id: entry.id,
        userId,
        mealLogId,
        foodItemId,
        foodName: entry.foodName,
        brand: entry.brand,
        quantity: entry.quantity,
        unit: entry.unit,
        quantityInBase: entry.quantityInBase,
        ...nutrients,
        createdAt: new Date(entry.createdAt),
      })
      .onConflictDoNothing();
    return { mealLogId };
  });
}

// "Repeat yesterday" (spec 9 HT-ADD-04): copies every meal of one day, with
// its entries, to another day. Entries keep their snapshot (names, quantities
// and nutrients exactly as logged), so a food since changed or removed from
// the catalog copies unchanged; its link is kept only while the user can
// still see the food. A target day that already has meals is only added to
// after the user confirms. Nothing is overwritten.

export type RepeatedMeals =
  | { status: "repeated"; mealCount: number; entryCount: number }
  | { status: "needs_confirm"; existingMeals: number };

export async function repeatMealsCore(userId: string, values: RepeatMealsValues): Promise<RepeatedMeals> {
  const { fromDate, toDate, confirm } = values;
  return db.transaction(async (tx) => {
    await lockUserMeals(tx, userId);
    const cipher = await userCipher(userId);
    const sources = (
      await tx
        .select()
        .from(mealLogs)
        .where(and(eq(mealLogs.userId, userId), eq(mealLogs.logDate, fromDate)))
        .orderBy(asc(mealLogs.createdAt))
    ).map((meal) => openNotes(cipher, MEAL, meal));
    const entries =
      sources.length === 0
        ? []
        : await tx
            .select()
            .from(foodEntries)
            .where(
              and(
                eq(foodEntries.userId, userId),
                inArray(
                  foodEntries.mealLogId,
                  sources.map((meal) => meal.id),
                ),
              ),
            )
            .orderBy(asc(foodEntries.createdAt));
    if (entries.length === 0) {
      throw new HealthValidationError("invalid", `Nothing is logged on ${formatIsoDate(fromDate)} to repeat.`);
    }
    const maxEntries = HEALTH_LIMITS.nutrition.repeatMaxEntries;
    if (entries.length > maxEntries) {
      throw new HealthValidationError(
        "invalid",
        `${formatIsoDate(fromDate)} has ${entries.length} foods; a repeat copies up to ${maxEntries}.`,
      );
    }

    if (!confirm) {
      const [{ existing }] = await tx
        .select({ existing: count() })
        .from(mealLogs)
        .where(and(eq(mealLogs.userId, userId), eq(mealLogs.logDate, toDate)));
      if (existing > 0) return { status: "needs_confirm", existingMeals: existing };
    }

    const visible = await loadVisibleFoods(
      tx,
      userId,
      entries.map((entry) => entry.foodItemId).filter((id): id is string => Boolean(id)),
    );
    let mealCount = 0;
    for (const meal of sources) {
      const rows = entries.filter((entry) => entry.mealLogId === meal.id);
      if (rows.length === 0) continue;
      const [copy] = await tx
        .insert(mealLogs)
        .values({ userId, logDate: toDate, mealType: meal.mealType, notes: meal.notes, notesEnc: sealNotes(cipher, MEAL, meal.notes) })
        .returning({ id: mealLogs.id });
      await tx.insert(foodEntries).values(
        rows.map((entry) => ({
          userId,
          mealLogId: copy.id,
          foodItemId: entry.foodItemId && visible.has(entry.foodItemId) ? entry.foodItemId : null,
          foodName: entry.foodName,
          brand: entry.brand,
          quantity: entry.quantity,
          unit: entry.unit,
          ...snapshotOf(entry),
        })),
      );
      mealCount += 1;
    }
    return { status: "repeated", mealCount, entryCount: entries.length };
  });
}

// ---------------------------------------------------------------------------
// Water (spec 6)
// ---------------------------------------------------------------------------
//
// One WaterLog row per drink; nothing is aggregated on write, so every drink
// can be edited, deleted or undone on its own. Writes for one user take a
// transaction-scoped advisory lock, so two concurrent adds can't both pass
// the daily cap.

async function lockUserWater(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`health-water:${userId}`}))`);
}

async function waterDayTotal(tx: Tx, userId: string, logDate: string): Promise<number> {
  const [{ total }] = await tx
    .select({ total: sql<number>`coalesce(sum(${waterLogs.amountMl}), 0)`.mapWith(Number) })
    .from(waterLogs)
    .where(and(eq(waterLogs.userId, userId), eq(waterLogs.logDate, logDate)));
  return total;
}

export type SavedWater = {
  id: string;
  logDate: string;
  amountMl: number;
  dayTotalMl: number;
  // The day is above the 10,000 ml warning line (still allowed).
  warning: boolean;
  // The same add arrived twice; this is the first one's row, nothing new
  // was written.
  duplicate: boolean;
};

// The newest drink of this amount on this day, if it was added within the
// duplicate window. Judged with clock_timestamp() on both sides (the insert
// stamps createdAt with it too): now() is the transaction's start time, so it
// would count the first request's whole transaction towards the window.
async function findDuplicateWater(tx: Tx, userId: string, logDate: string, amountMl: number): Promise<string | null> {
  const [recent] = await tx
    .select({
      id: waterLogs.id,
      createdAt: waterLogs.createdAt,
      now: sql<Date>`clock_timestamp()`.mapWith((value) => new Date(value)),
    })
    .from(waterLogs)
    .where(
      and(
        eq(waterLogs.userId, userId),
        eq(waterLogs.logDate, logDate),
        eq(waterLogs.amountMl, amountMl),
        sql`${waterLogs.createdAt} > clock_timestamp() - make_interval(secs => ${HEALTH_LIMITS.water.duplicateWindowMs / 1000})`,
      ),
    )
    .orderBy(desc(waterLogs.createdAt))
    .limit(1);
  return recent && isDuplicateWaterAdd(recent.createdAt, recent.now) ? recent.id : null;
}

// Logs one drink. Rejects it when the day would go past 15,000 ml. The same
// amount for the same day again within 1.5 s returns the first row instead of
// a second one; the advisory lock makes that hold for concurrent requests.
// `loggedAt` is when it was drunk (lib/health/log-time.ts); null means now.
export async function addWaterCore(
  userId: string,
  values: WaterLogValues,
  loggedAt: Date | null = null,
): Promise<SavedWater> {
  const amountMl = values.amountMl as number;
  return db.transaction(async (tx) => {
    await lockUserWater(tx, userId);
    // Checked first, as close to the lock as possible.
    const duplicate = await findDuplicateWater(tx, userId, values.logDate, amountMl);
    const dayTotalMl = await waterDayTotal(tx, userId, values.logDate);
    if (duplicate) {
      return {
        id: duplicate,
        logDate: values.logDate,
        amountMl,
        dayTotalMl,
        warning: dayTotalMl > HEALTH_LIMITS.water.dailyWarnMl,
        duplicate: true,
      };
    }

    const cap = assertWaterDailyCap(dayTotalMl, amountMl);

    const [created] = await tx
      .insert(waterLogs)
      .values({
        userId,
        logDate: values.logDate,
        amountMl,
        loggedAt: loggedAt ?? sql`clock_timestamp()`,
        createdAt: sql`clock_timestamp()`,
      })
      .returning({ id: waterLogs.id });
    return {
      id: created.id,
      logDate: values.logDate,
      amountMl,
      dayTotalMl: cap.totalMl,
      warning: cap.warning,
      duplicate: false,
    };
  });
}

async function loadOwnedWater(tx: Tx, userId: string, id: string): Promise<WaterLog> {
  const [row] = await tx
    .select()
    .from(waterLogs)
    .where(and(eq(waterLogs.id, id), eq(waterLogs.userId, userId)))
    .limit(1);
  if (!row) throw new HealthValidationError("not_found", "That entry no longer exists.");
  return row;
}

// Changes a drink's amount, and nothing else (its date and time stay).
export async function updateWaterCore(userId: string, values: UpdateWaterValues): Promise<SavedWater> {
  const amountMl = values.amountMl as number;
  return db.transaction(async (tx) => {
    await lockUserWater(tx, userId);
    const row = await loadOwnedWater(tx, userId, values.id);
    const others = (await waterDayTotal(tx, userId, row.logDate)) - row.amountMl;
    const cap = assertWaterDailyCap(others, amountMl);

    await tx.update(waterLogs).set({ amountMl }).where(and(eq(waterLogs.id, row.id), eq(waterLogs.userId, userId)));
    return {
      id: row.id,
      logDate: row.logDate,
      amountMl,
      dayTotalMl: cap.totalMl,
      warning: cap.warning,
      duplicate: false,
    };
  });
}

// Deletes one of the user's drinks and returns it as it was.
export async function deleteWaterCore(userId: string, id: string): Promise<WaterLog> {
  return db.transaction(async (tx) => {
    await lockUserWater(tx, userId);
    const row = await loadOwnedWater(tx, userId, id);
    await tx.delete(waterLogs).where(and(eq(waterLogs.id, row.id), eq(waterLogs.userId, userId)));
    return row;
  });
}

// Puts back a deleted drink from a verified undo token: same id, date, amount
// and times, so a second undo does nothing. The daily cap still applies,
// since more may have been logged since the delete.
export async function restoreWaterCore(userId: string, water: DeletedWater): Promise<{ restored: boolean }> {
  return db.transaction(async (tx) => {
    await lockUserWater(tx, userId);
    const [existing] = await tx
      .select({ id: waterLogs.id })
      .from(waterLogs)
      .where(and(eq(waterLogs.id, water.id), eq(waterLogs.userId, userId)))
      .limit(1);
    if (existing) return { restored: false };

    assertWaterDailyCap(await waterDayTotal(tx, userId, water.logDate), water.amountMl);

    const inserted = await tx
      .insert(waterLogs)
      .values({
        id: water.id,
        userId,
        logDate: water.logDate,
        amountMl: water.amountMl,
        loggedAt: new Date(water.loggedAt),
        createdAt: new Date(water.createdAt),
      })
      .onConflictDoNothing()
      .returning({ id: waterLogs.id });
    return { restored: inserted.length > 0 };
  });
}

// ---------------------------------------------------------------------------
// Activity (spec 7)
// ---------------------------------------------------------------------------
//
// One ActivityLog row per walk or workout; nothing is aggregated on write, so
// day totals are sums over rows. Writes for one user take a transaction-scoped
// advisory lock, so a merge never races an edit of the rows it merges.

async function lockUserActivity(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`health-activity:${userId}`}))`);
}

export type SavedActivity = {
  id: string;
  logDate: string;
  type: ActivityType;
  caloriesBurned: number | null;
  caloriesBurnedManual: boolean;
};

// The weight burn estimates use: the latest weigh-in, then the profile's
// current weight, then 70 kg.
async function loadBurnWeight(executor: Executor, userId: string): Promise<BurnWeight> {
  const [[latest], [profile]] = await Promise.all([
    executor
      .select({ weightKg: bodyMetrics.weightKg, weightKgEnc: bodyMetrics.weightKgEnc })
      .from(bodyMetrics)
      .where(eq(bodyMetrics.userId, userId))
      .orderBy(desc(bodyMetrics.logDate))
      .limit(1),
    executor
      .select({ weightKg: healthProfiles.currentWeightKg, weightKgEnc: healthProfiles.currentWeightKgEnc })
      .from(healthProfiles)
      .where(eq(healthProfiles.userId, userId))
      .limit(1),
  ]);
  const cipher = await userCipher(userId);
  const kg = (r?: { weightKg: number | null; weightKgEnc: string | null }, table = METRIC, col = "weightKg") =>
    r ? cipher.openNumber(table, col, r.weightKgEnc, r.weightKg) : undefined;
  return resolveBurnWeight(kg(latest), kg(profile, "HealthProfile", "currentWeightKg"));
}

// The columns an entry's form values set. Steps and minutes are already whole
// numbers (the schema rounds them). A typed calorie value is kept exactly as
// a manual override; otherwise the server estimates it (HT-ACT-02).
function activityColumns(values: ActivityLogValues, weightKg: number, cipher: FieldCipher) {
  const manual = values.caloriesBurned ?? null;
  const steps = values.steps ?? null;
  const durationMin = values.durationMin ?? null;
  return {
    logDate: values.logDate,
    type: values.type,
    steps,
    durationMin,
    distanceKm: values.distanceKm ?? null,
    intensity: values.intensity,
    caloriesBurned:
      manual ??
      autoCaloriesBurned(
        { type: values.type, intensity: values.intensity, steps, durationMin, estimateFromSteps: values.estimateFromSteps },
        weightKg,
      ),
    caloriesBurnedManual: manual !== null,
    notes: values.notes ?? null,
    notesEnc: sealNotes(cipher, ACTIVITY, values.notes ?? null),
  };
}

function toSavedActivity(row: Pick<ActivityLog, "id" | "logDate" | "type" | "caloriesBurned" | "caloriesBurnedManual">): SavedActivity {
  return {
    id: row.id,
    logDate: row.logDate,
    type: row.type as ActivityType,
    caloriesBurned: row.caloriesBurned,
    caloriesBurnedManual: row.caloriesBurnedManual,
  };
}

function assertActivityValues(values: ActivityLogValues): void {
  assertActivityConsistency({
    type: values.type,
    steps: values.steps ?? null,
    durationMin: values.durationMin ?? null,
    distanceKm: values.distanceKm ?? null,
  });
}

export async function addActivityCore(
  userId: string,
  values: ActivityLogValues,
  loggedAt: Date | null = null,
): Promise<SavedActivity> {
  assertActivityValues(values);
  return db.transaction(async (tx) => {
    await lockUserActivity(tx, userId);
    const { weightKg } = await loadBurnWeight(tx, userId);
    const [created] = await tx
      .insert(activityLogs)
      .values({ userId, ...activityColumns(values, weightKg, await userCipher(userId)), loggedAt: loggedAt ?? sql`now()` })
      .returning();
    return toSavedActivity(created);
  });
}

async function loadOwnedActivity(tx: Tx, userId: string, id: string): Promise<ActivityLog> {
  const [row] = await tx
    .select()
    .from(activityLogs)
    .where(and(eq(activityLogs.id, id), eq(activityLogs.userId, userId)))
    .limit(1);
  if (!row) throw new HealthValidationError("not_found", "That entry no longer exists.");
  return openNotes(await userCipher(userId), ACTIVITY, row);
}

// Replaces every field of one of the user's entries. An auto burn is
// recalculated from the new values and the current weight; a manual one is
// kept as typed.
// `loggedAt` undefined keeps the entry's time.
export async function updateActivityCore(
  userId: string,
  values: ActivityLogValues,
  loggedAt?: Date | null,
): Promise<SavedActivity> {
  if (!values.id) throw new HealthValidationError("not_found", "That entry no longer exists.");
  assertActivityValues(values);
  const id = values.id;
  return db.transaction(async (tx) => {
    await lockUserActivity(tx, userId);
    const row = await loadOwnedActivity(tx, userId, id);
    const { weightKg } = await loadBurnWeight(tx, userId);
    const [updated] = await tx
      .update(activityLogs)
      .set({
        ...activityColumns(values, weightKg, await userCipher(userId)),
        ...(loggedAt === undefined ? {} : { loggedAt: loggedAt ?? sql`now()` }),
      })
      .where(and(eq(activityLogs.id, row.id), eq(activityLogs.userId, userId)))
      .returning();
    return toSavedActivity(updated);
  });
}

// Deletes one of the user's entries and returns it as it was, for undo.
export async function deleteActivityCore(userId: string, id: string): Promise<ActivityLog> {
  return db.transaction(async (tx) => {
    await lockUserActivity(tx, userId);
    const row = await loadOwnedActivity(tx, userId, id);
    await tx.delete(activityLogs).where(and(eq(activityLogs.id, row.id), eq(activityLogs.userId, userId)));
    return row;
  });
}

export function toDeletedActivity(row: ActivityLog): DeletedActivity {
  return {
    id: row.id,
    logDate: row.logDate,
    type: row.type as ActivityType,
    steps: row.steps,
    durationMin: row.durationMin,
    distanceKm: row.distanceKm,
    intensity: row.intensity as Intensity,
    caloriesBurned: row.caloriesBurned,
    caloriesBurnedManual: row.caloriesBurnedManual,
    notes: row.notes,
    loggedAt: row.loggedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// A merged entry starts when its first one did.
function earliestLoggedAt(rows: ActivityLog[]): Date | null {
  const times = rows.flatMap((row) => (row.loggedAt ? [row.loggedAt.getTime()] : []));
  return times.length > 0 ? new Date(Math.min(...times)) : null;
}

export type MergedActivity = { id: string; logDate: string; steps: number; merged: ActivityLog[] };

// Combines a day's steps-only entries into one (HT-ACT-06), in one
// transaction: the merged row is inserted and the originals deleted together,
// so no orphan rows are left either way. `ids` are the rows the user saw; if
// any has changed or gone, nothing is merged.
export async function mergeStepEntriesCore(
  userId: string,
  { logDate, ids }: { logDate: string; ids: string[] },
  today: string,
): Promise<MergedActivity> {
  assertNotFutureDate(logDate, today);
  const unique = [...new Set(ids)];
  return db.transaction(async (tx) => {
    await lockUserActivity(tx, userId);
    const cipher = await userCipher(userId);
    const rows = (
      await tx
        .select()
        .from(activityLogs)
        .where(and(eq(activityLogs.userId, userId), inArray(activityLogs.id, unique)))
        .orderBy(asc(activityLogs.createdAt), asc(activityLogs.id))
    ).map((row) => openNotes(cipher, ACTIVITY, row));
    if (rows.length !== unique.length || rows.some((row) => row.logDate !== logDate)) {
      throw new HealthValidationError("not_found", "Some of these entries changed. Refresh and try again.");
    }

    const { weightKg } = await loadBurnWeight(tx, userId);
    const plan = planStepMerge(rows.map(toActivityEntryRow), { today, weightKg });
    if (!plan.ok) throw new HealthValidationError("invalid", plan.message);

    const [created] = await tx
      .insert(activityLogs)
      .values({ userId, ...plan.merged, notesEnc: sealNotes(cipher, ACTIVITY, plan.merged.notes), loggedAt: earliestLoggedAt(rows) })
      .returning({ id: activityLogs.id });
    await tx.delete(activityLogs).where(and(eq(activityLogs.userId, userId), inArray(activityLogs.id, unique)));
    return { id: created.id, logDate, steps: plan.merged.steps, merged: rows };
  });
}

// Undoes a delete or a merge from a verified token: removes the merged row
// (if any) and re-inserts the originals with their ids and times, so a second
// undo does nothing.
export async function restoreActivityCore(
  userId: string,
  { restore, remove }: { restore: DeletedActivity[]; remove: string | null },
): Promise<{ restored: number }> {
  return db.transaction(async (tx) => {
    await lockUserActivity(tx, userId);
    if (remove) {
      await tx.delete(activityLogs).where(and(eq(activityLogs.id, remove), eq(activityLogs.userId, userId)));
    }
    const cipher = await userCipher(userId);
    const inserted = await tx
      .insert(activityLogs)
      .values(
        restore.map((row) => ({
          ...row,
          notesEnc: sealNotes(cipher, ACTIVITY, row.notes),
          userId,
          loggedAt: row.loggedAt ? new Date(row.loggedAt) : null,
          createdAt: new Date(row.createdAt),
          updatedAt: new Date(row.updatedAt),
        })),
      )
      .onConflictDoNothing()
      .returning({ id: activityLogs.id });
    return { restored: inserted.length };
  });
}
