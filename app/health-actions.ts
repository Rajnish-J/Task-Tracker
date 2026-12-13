"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUserId } from "@/lib/auth-session";
import { pickTargets, type HealthTargets } from "@/lib/health/calculations";
import type { Sex } from "@/lib/health/constants";
import { getHealthProfile } from "@/lib/health/data";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import {
  applyRecalculatedTargetsCore,
  createCustomFoodCore,
  deleteBodyMetricCore,
  HealthMutationError,
  saveBodyMetricCore,
  saveOnboardingCore,
  updateHealthSettingsCore,
  type HealthSettingsUpdate,
} from "@/lib/health/mutations";
import {
  activitySettingsSchema,
  bodyMetricSchema,
  foodItemSchema,
  formDataToObject,
  goalSettingsSchema,
  HEALTH_SETTINGS_SECTIONS,
  onboardingSchema,
  profileSettingsSchema,
  targetsSchemaFor,
  toFieldErrors,
  unitSettingsSchema,
  type FieldErrors,
} from "@/lib/health/schemas";
import { getHealthToday, getLatestAllowedLogDate } from "@/lib/health/today";

// Server actions for the health profile, targets and body metrics (spec 3)
// and the food catalog (spec 4).
// Thin wrappers over lib/health/mutations.ts: parse FormData with the shared
// Zod schemas, take the user from the session (never from the form), run the
// core, revalidate every health page.
//
// Validation failures are returned, not thrown, so forms keep what the user
// typed and show inline messages. Personal-only: no teamId is read.

export type HealthActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; fieldErrors: FieldErrors; message: string };

function invalid(fieldErrors: FieldErrors, message = "Check the highlighted fields."): HealthActionResult<never> {
  return { ok: false, fieldErrors, message };
}

function fromMutationError(error: unknown): HealthActionResult<never> {
  if (error instanceof HealthMutationError) return invalid(error.fieldErrors, error.message);
  throw error;
}

function revalidateHealth() {
  revalidatePath("/health", "layout");
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export async function saveOnboarding(formData: FormData): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const today = await getHealthToday();
  const parsed = onboardingSchema(today).safeParse(formDataToObject(formData));
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));

  try {
    await saveOnboardingCore(userId, parsed.data, today);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  redirect("/health");
}

// ---------------------------------------------------------------------------
// Body metrics
// ---------------------------------------------------------------------------

export type SaveBodyMetricData = {
  logDate: string;
  weightKg: number;
  deltaKg: number | null;
};

export async function saveBodyMetric(formData: FormData): Promise<HealthActionResult<SaveBodyMetricData>> {
  const userId = await getCurrentUserId();
  const latest = await getLatestAllowedLogDate();
  const parsed = bodyMetricSchema(latest).safeParse(formDataToObject(formData));
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));

  try {
    const saved = await saveBodyMetricCore(userId, parsed.data);
    revalidateHealth();
    return {
      ok: true,
      data: { logDate: saved.metric.logDate, weightKg: saved.metric.weightKg, deltaKg: saved.deltaKg },
    };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function deleteBodyMetric(id: string): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const parsedId = z.string().min(1).max(64).safeParse(id);
  if (!parsedId.success) return invalid({}, "That weigh-in no longer exists.");
  try {
    await deleteBodyMetricCore(userId, parsedId.data);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

// One action for every settings section; the form says which via a hidden
// "section" field.
export async function updateHealthSettings(formData: FormData): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const raw = formDataToObject(formData);
  const section = z.enum(HEALTH_SETTINGS_SECTIONS).safeParse(raw.section);
  if (!section.success) return invalid({}, "Unknown settings section.");

  let update: HealthSettingsUpdate;
  switch (section.data) {
    case "profile": {
      const parsed = profileSettingsSchema(await getHealthToday()).safeParse(raw);
      if (!parsed.success) return invalid(toFieldErrors(parsed.error));
      update = {
        section: "profile",
        values: { dateOfBirth: parsed.data.dateOfBirth, sex: parsed.data.sex, heightCm: parsed.data.heightCm },
      };
      break;
    }
    case "goal": {
      const parsed = goalSettingsSchema.safeParse(raw);
      if (!parsed.success) return invalid(toFieldErrors(parsed.error));
      update = {
        section: "goal",
        values: {
          goal: parsed.data.goal,
          targetWeightKg: parsed.data.targetWeightKg as number | null,
          weeklyRateKg: parsed.data.weeklyRateKg as number,
        },
      };
      break;
    }
    case "activity": {
      const parsed = activitySettingsSchema.safeParse(raw);
      if (!parsed.success) return invalid(toFieldErrors(parsed.error));
      update = { section: "activity", values: parsed.data };
      break;
    }
    case "targets": {
      const profile = await getHealthProfile();
      const parsed = targetsSchemaFor((profile?.sex ?? "other") as Sex).safeParse(raw);
      if (!parsed.success) return invalid(toFieldErrors(parsed.error));
      update = { section: "targets", values: pickTargets(parsed.data as HealthTargets) };
      break;
    }
    case "units": {
      const parsed = unitSettingsSchema.safeParse(raw);
      if (!parsed.success) return invalid(toFieldErrors(parsed.error));
      update = { section: "units", values: parsed.data };
      break;
    }
  }

  try {
    await updateHealthSettingsCore(userId, update);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  return { ok: true, data: undefined };
}

// Applies freshly calculated targets. The UI only calls this from the
// Recalculate preview's confirm button.
export async function applyRecalculatedTargets(): Promise<HealthActionResult<HealthTargets>> {
  const userId = await getCurrentUserId();
  try {
    const result = await applyRecalculatedTargetsCore(userId, await getHealthToday());
    revalidateHealth();
    return { ok: true, data: pickTargets(result) };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Food catalog (spec 4)
// ---------------------------------------------------------------------------

// Creates one of the user's own foods and returns it in the search-result
// shape, so the combobox can select it straight away. Aliases arrive as one
// comma-separated field; source and owner are never taken from the form.
export async function createCustomFood(formData: FormData): Promise<HealthActionResult<FoodSearchResult>> {
  const userId = await getCurrentUserId();
  const raw = formDataToObject(formData);
  const aliases = typeof raw.aliases === "string" ? raw.aliases.split(/[,;|]/).map((alias) => alias.trim()).filter(Boolean) : [];
  const parsed = foodItemSchema.safeParse({ ...raw, aliases, source: null, sourceRef: null });
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));

  try {
    const food = await createCustomFoodCore(userId, parsed.data);
    revalidatePath("/health/settings/foods");
    return { ok: true, data: food };
  } catch (error) {
    return fromMutationError(error);
  }
}
