"use server";

import { createHash } from "node:crypto";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentUserId } from "@/lib/auth-session";
import { checkActivityConsistency, describeActivity } from "@/lib/health/activity";
import { pickTargets, type HealthTargets } from "@/lib/health/calculations";
import { HEALTH_LIMITS, MEAL_TYPE_VALUES, type FoodImportFormat, type Sex } from "@/lib/health/constants";
import { getHealthProfile, getLastMealOfType } from "@/lib/health/data";
import {
  detectFoodImportFormat,
  parseFoodImport,
  type FoodImportSummary,
  type ImportIssue,
  type SourceUnitHints,
} from "@/lib/health/food-import";
import { importFoodRows, type FoodImportReport } from "@/lib/health/food-import-service";
import type { MealForEdit } from "@/lib/health/nutrition";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { isIsoDate } from "@/lib/health/dates";
import { MASS_UNIT_VALUES, NUTRIENT_KEYS, NUTRIENTS, type MassUnit } from "@/lib/health/nutrients";
import {
  addActivityCore,
  addWaterCore,
  applyRecalculatedTargetsCore,
  createCustomFoodCore,
  createMealLogCore,
  repeatMealsCore,
  type RepeatedMeals,
  deleteActivityCore,
  deleteBodyMetricCore,
  deleteFoodEntryCore,
  deleteMealLogCore,
  deleteWaterCore,
  HealthMutationError,
  mergeStepEntriesCore,
  restoreActivityCore,
  restoreFoodEntryCore,
  restoreWaterCore,
  saveBodyMetricCore,
  saveOnboardingCore,
  toDeletedActivity,
  updateActivityCore,
  updateFoodEntryCore,
  updateHealthSettingsCore,
  updateMealLogCore,
  updateWaterCore,
  type HealthSettingsUpdate,
  type SavedActivity,
  type SavedWater,
  type UpdatedEntry,
} from "@/lib/health/mutations";
import {
  activityLogSchema,
  activitySettingsSchema,
  addWaterSchema,
  bodyMetricSchema,
  foodEntryUpdateSchema,
  foodItemSchema,
  formDataToObject,
  goalSettingsSchema,
  HEALTH_SETTINGS_SECTIONS,
  mealLogSchema,
  onboardingSchema,
  profileSettingsSchema,
  repeatMealsSchema,
  targetsSchemaFor,
  toFieldErrors,
  unitSettingsSchema,
  updateWaterSchema,
  type ActivityLogValues,
  type FieldErrors,
} from "@/lib/health/schemas";
import { getHealthToday, getLatestAllowedLogDate } from "@/lib/health/today";
import {
  createActivityUndoToken,
  createUndoToken,
  createWaterUndoToken,
  undoSecret,
  verifyActivityUndoToken,
  verifyUndoToken,
  verifyWaterUndoToken,
} from "@/lib/health/undo-token";

// Server actions for the health profile, targets and body metrics (spec 3),
// the food catalog (spec 4), meal logging (spec 5), water (spec 6) and
// activity (spec 7).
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

// ---------------------------------------------------------------------------
// Food import (spec 4 HT-FOOD-04)
// ---------------------------------------------------------------------------
//
// Two steps. Preview parses and reports without writing. Commit receives the
// same raw payload again (never rows transformed by the browser), re-parses it
// and checks it against the preview's hash, so it writes exactly the rows
// that were previewed. In-app imports update the shared global catalog.

const PREVIEW_ROWS = 25;
const PREVIEW_ISSUES = 50;

export type FoodImportPreviewRow = {
  row: number;
  name: string;
  brand: string | null;
  category: string;
  baseUnit: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  status: "ok" | "warning";
};

export type FoodImportPreview = {
  format: FoodImportFormat;
  fileName: string;
  summary: FoodImportSummary;
  rows: FoodImportPreviewRow[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
  payloadHash: string;
};

type ImportInput = {
  payload: string;
  fileName: string;
  format: FoodImportFormat;
  defaultSource: string | null;
  hints: SourceUnitHints;
};

function readImportForm(formData: FormData): ImportInput | HealthActionResult<never> {
  const payload = formData.get("payload");
  if (typeof payload !== "string" || payload.trim() === "") {
    return invalid({ payload: "Choose a file or paste some data." }, "There's nothing to import.");
  }
  const maxBytes = HEALTH_LIMITS.food.importMaxBytesApp;
  if (new TextEncoder().encode(payload).length > maxBytes) {
    return invalid({ payload: "The data is larger than 2 MB. Split it, or use the import script." }, "The file is too large.");
  }
  const rawName = formData.get("fileName");
  const fileName = (typeof rawName === "string" && rawName.trim() ? rawName.trim() : "pasted data").slice(0, 200);
  const rawFormat = formData.get("format");
  const format: FoodImportFormat =
    rawFormat === "csv" || rawFormat === "json" ? rawFormat : detectFoodImportFormat(fileName, payload);
  const rawSource = formData.get("defaultSource");
  const defaultSource =
    typeof rawSource === "string" && rawSource.trim() ? rawSource.trim().slice(0, HEALTH_LIMITS.food.sourceMaxLength) : null;

  const hints: SourceUnitHints = {};
  for (const key of NUTRIENT_KEYS) {
    if (!NUTRIENTS[key].micro) continue;
    const value = formData.get(`unit_${key}`);
    if (typeof value === "string" && (MASS_UNIT_VALUES as readonly string[]).includes(value)) {
      hints[key] = value as MassUnit;
    }
  }
  return { payload, fileName, format, defaultSource, hints };
}

// A missing unit hint means the stored unit, so the hash treats them alike:
// the screen filling in defaults after a preview doesn't invalidate it.
function importHash(input: ImportInput): string {
  const hints = NUTRIENT_KEYS.map((key) => input.hints[key] ?? NUTRIENTS[key].unit).join(",");
  return createHash("sha256")
    .update(`${input.format}\n${input.defaultSource ?? ""}\n${hints}\n${input.payload}`)
    .digest("hex");
}

function parseImport(input: ImportInput) {
  return parseFoodImport(input.payload, input.format, {
    sourceUnitHints: input.hints,
    defaultSource: input.defaultSource,
    maxBytes: HEALTH_LIMITS.food.importMaxBytesApp,
  });
}

export async function previewFoodImport(formData: FormData): Promise<HealthActionResult<FoodImportPreview>> {
  await getCurrentUserId();
  const input = readImportForm(formData);
  if ("ok" in input) return input;

  const parsed = parseImport(input);
  const warningRows = new Set(parsed.warnings.map((warning) => warning.row));
  return {
    ok: true,
    data: {
      format: input.format,
      fileName: input.fileName,
      summary: parsed.summary,
      rows: parsed.rows.slice(0, PREVIEW_ROWS).map((row) => ({
        row: row.row,
        name: row.name,
        brand: row.brand,
        category: row.category,
        baseUnit: row.baseUnit,
        calories: row.calories,
        proteinG: row.proteinG,
        carbsG: row.carbsG,
        fatG: row.fatG,
        status: warningRows.has(row.row) ? "warning" : "ok",
      })),
      errors: parsed.errors.slice(0, PREVIEW_ISSUES),
      warnings: parsed.warnings.slice(0, PREVIEW_ISSUES),
      payloadHash: importHash(input),
    },
  };
}

export async function commitFoodImport(formData: FormData): Promise<HealthActionResult<FoodImportReport>> {
  const userId = await getCurrentUserId();
  const input = readImportForm(formData);
  if ("ok" in input) return input;
  if (formData.get("payloadHash") !== importHash(input)) {
    return invalid({}, "The data changed since the preview. Preview it again before importing.");
  }

  const parsed = parseImport(input);
  if (parsed.rows.length === 0) return invalid({}, "No valid rows to import.");

  const report = await importFoodRows(parsed, {
    userId,
    scope: { kind: "global" },
    fileName: input.fileName,
    format: input.format,
  });
  revalidatePath("/health/settings/foods");
  if (report.status === "failed") return invalid({}, "The import failed and nothing was saved. Try again.");
  return { ok: true, data: report };
}

// ---------------------------------------------------------------------------
// Meals and food entries (spec 5)
// ---------------------------------------------------------------------------
//
// The composer posts food ids, quantities and units; every nutrient is
// recomputed on the server from the catalog (lib/health/mutations.ts).
// revalidateHealth() refreshes the whole /health layout, which covers the
// dashboard, every nutrition page and the food catalog's recent foods.

export type SaveMealData = { mealLogId: string; entryCount: number; duplicate: boolean };

async function saveMeal(formData: FormData, mode: "create" | "update"): Promise<HealthActionResult<SaveMealData>> {
  const userId = await getCurrentUserId();
  const parsed = mealLogSchema(await getLatestAllowedLogDate()).safeParse(formDataToObject(formData));
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));
  if (mode === "update" && !parsed.data.mealLogId) return invalid({}, "That meal no longer exists.");

  try {
    const saved =
      mode === "create" ? await createMealLogCore(userId, parsed.data) : await updateMealLogCore(userId, parsed.data);
    revalidateHealth();
    return { ok: true, data: saved };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function createMeal(formData: FormData): Promise<HealthActionResult<SaveMealData>> {
  return saveMeal(formData, "create");
}

export async function updateMeal(formData: FormData): Promise<HealthActionResult<SaveMealData>> {
  return saveMeal(formData, "update");
}

// "Repeat yesterday" (spec 9 HT-ADD-04). Returns needs_confirm, without
// writing, when the target day already has meals and `confirm` isn't set.
export async function repeatMeals(input: {
  fromDate: string;
  toDate: string;
  confirm?: boolean;
}): Promise<HealthActionResult<RepeatedMeals>> {
  const userId = await getCurrentUserId();
  const parsed = repeatMealsSchema(await getLatestAllowedLogDate()).safeParse(input);
  if (!parsed.success) {
    const fieldErrors = toFieldErrors(parsed.error);
    return invalid(fieldErrors, fieldErrors.fromDate ?? fieldErrors.toDate ?? "Those dates can't be repeated.");
  }
  try {
    const result = await repeatMealsCore(userId, parsed.data);
    if (result.status === "repeated") revalidateHealth();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// The composer's "Repeat last meal": the latest meal of this type, if any.
const mealTypeInput = z.enum(MEAL_TYPE_VALUES);

export async function getLastMeal(mealType: string): Promise<HealthActionResult<MealForEdit | null>> {
  const parsed = mealTypeInput.safeParse(mealType);
  if (!parsed.success) return invalid({}, "Choose a meal.");
  return { ok: true, data: await getLastMealOfType(parsed.data) };
}

const recordId = z.string().trim().min(1).max(64);

export async function deleteMeal(mealLogId: string): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const parsedId = recordId.safeParse(mealLogId);
  if (!parsedId.success) return invalid({}, "That meal no longer exists.");
  try {
    await deleteMealLogCore(userId, parsedId.data);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  return { ok: true, data: undefined };
}

export async function updateFoodEntry(formData: FormData): Promise<HealthActionResult<UpdatedEntry>> {
  const userId = await getCurrentUserId();
  const parsed = foodEntryUpdateSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));
  try {
    const updated = await updateFoodEntryCore(userId, parsed.data);
    revalidateHealth();
    return { ok: true, data: updated };
  } catch (error) {
    return fromMutationError(error);
  }
}

export type DeleteFoodEntryData = { foodName: string; mealDeleted: boolean; undoToken: string };

// Deletes one entry (and its meal, if it was the last). The returned token
// lets restoreFoodEntry put back the exact snapshot for a short while.
export async function deleteFoodEntry(entryId: string): Promise<HealthActionResult<DeleteFoodEntryData>> {
  const userId = await getCurrentUserId();
  const parsedId = recordId.safeParse(entryId);
  if (!parsedId.success) return invalid({}, "That entry no longer exists.");
  try {
    const deleted = await deleteFoodEntryCore(userId, parsedId.data);
    revalidateHealth();
    return {
      ok: true,
      data: {
        foodName: deleted.entry.foodName,
        mealDeleted: deleted.mealDeleted,
        undoToken: createUndoToken({ userId, entry: deleted.entry, meal: deleted.meal }, undoSecret()),
      },
    };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function restoreFoodEntry(undoToken: string): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const payload = verifyUndoToken(undoToken, userId, undoSecret());
  if (!payload) return invalid({}, "That entry can no longer be restored.");
  try {
    await restoreFoodEntryCore(userId, payload);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Water (spec 6)
// ---------------------------------------------------------------------------
//
// The daily cap is checked in the mutation, server-side only. A day above
// 10,000 ml is saved with `warning: true`, which the UI shows as a toast.

export type SaveWaterData = SavedWater;

export async function addWater(formData: FormData): Promise<HealthActionResult<SaveWaterData>> {
  const userId = await getCurrentUserId();
  const [latest, today] = await Promise.all([getLatestAllowedLogDate(), getHealthToday()]);
  const parsed = addWaterSchema(latest, today).safeParse(formDataToObject(formData));
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));
  try {
    const saved = await addWaterCore(userId, parsed.data);
    revalidateHealth();
    return { ok: true, data: saved };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function updateWater(formData: FormData): Promise<HealthActionResult<SaveWaterData>> {
  const userId = await getCurrentUserId();
  const parsed = updateWaterSchema.safeParse(formDataToObject(formData));
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));
  try {
    const saved = await updateWaterCore(userId, parsed.data);
    revalidateHealth();
    return { ok: true, data: saved };
  } catch (error) {
    return fromMutationError(error);
  }
}

export type DeleteWaterData = { amountMl: number; logDate: string; undoToken: string };

// Deletes one drink. The returned token lets restoreWater put it back exactly
// (same id, date, amount and time) for a short while.
export async function deleteWater(id: string): Promise<HealthActionResult<DeleteWaterData>> {
  const userId = await getCurrentUserId();
  const parsedId = recordId.safeParse(id);
  if (!parsedId.success) return invalid({}, "That entry no longer exists.");
  try {
    const deleted = await deleteWaterCore(userId, parsedId.data);
    revalidateHealth();
    const water = {
      id: deleted.id,
      logDate: deleted.logDate,
      amountMl: deleted.amountMl,
      loggedAt: deleted.loggedAt.toISOString(),
      createdAt: deleted.createdAt.toISOString(),
    };
    return {
      ok: true,
      data: {
        amountMl: deleted.amountMl,
        logDate: deleted.logDate,
        undoToken: createWaterUndoToken({ userId, water }, undoSecret()),
      },
    };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function restoreWater(undoToken: string): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const payload = verifyWaterUndoToken(undoToken, userId, undoSecret());
  if (!payload) return invalid({}, "That entry can no longer be restored.");
  try {
    await restoreWaterCore(userId, payload.water);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  return { ok: true, data: undefined };
}

// ---------------------------------------------------------------------------
// Activity (spec 7)
// ---------------------------------------------------------------------------
//
// Steps-only walks and timed workouts share one form and one table. Every
// write revalidates the health layout, so the dashboard, /health/steps and
// /health/activity all refresh.

// `warnings`: rules that don't block the save (e.g. an unusually fast
// cadence), shown as a toast.
export type SaveActivityData = SavedActivity & { warnings: string[] };

function activityWarnings(values: ActivityLogValues): string[] {
  return checkActivityConsistency({
    type: values.type,
    steps: values.steps ?? null,
    durationMin: values.durationMin ?? null,
    distanceKm: values.distanceKm ?? null,
  }).warnings;
}

async function parseActivity(formData: FormData) {
  const [latest, today] = await Promise.all([getLatestAllowedLogDate(), getHealthToday()]);
  return activityLogSchema(latest, today).safeParse(formDataToObject(formData));
}

export async function addActivity(formData: FormData): Promise<HealthActionResult<SaveActivityData>> {
  const userId = await getCurrentUserId();
  const parsed = await parseActivity(formData);
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));
  try {
    const saved = await addActivityCore(userId, parsed.data);
    revalidateHealth();
    return { ok: true, data: { ...saved, warnings: activityWarnings(parsed.data) } };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function updateActivity(formData: FormData): Promise<HealthActionResult<SaveActivityData>> {
  const userId = await getCurrentUserId();
  const parsed = await parseActivity(formData);
  if (!parsed.success) return invalid(toFieldErrors(parsed.error));
  if (!parsed.data.id) return invalid({}, "That entry no longer exists.");
  try {
    const saved = await updateActivityCore(userId, parsed.data);
    revalidateHealth();
    return { ok: true, data: { ...saved, warnings: activityWarnings(parsed.data) } };
  } catch (error) {
    return fromMutationError(error);
  }
}

export type DeleteActivityData = { label: string; logDate: string; undoToken: string };

// Deletes one entry. The returned token lets restoreActivity put it back
// exactly (same id, values and times) for a short while.
export async function deleteActivity(id: string): Promise<HealthActionResult<DeleteActivityData>> {
  const userId = await getCurrentUserId();
  const parsedId = recordId.safeParse(id);
  if (!parsedId.success) return invalid({}, "That entry no longer exists.");
  try {
    const deleted = await deleteActivityCore(userId, parsedId.data);
    revalidateHealth();
    const row = toDeletedActivity(deleted);
    return {
      ok: true,
      data: {
        label: describeActivity(row),
        logDate: row.logDate,
        undoToken: createActivityUndoToken({ userId, restore: [row], remove: null }, undoSecret()),
      },
    };
  } catch (error) {
    return fromMutationError(error);
  }
}

const mergeStepsInput = z.object({
  logDate: z.string().refine(isIsoDate, "Choose a valid date."),
  ids: z.array(recordId).min(2).max(100),
});

export type MergeStepsData = { id: string; steps: number; count: number; undoToken: string };

// Merges a day's steps-only entries into one (HT-ACT-06). Undo removes the
// merged row and restores the originals.
export async function mergeStepEntries(input: { logDate: string; ids: string[] }): Promise<HealthActionResult<MergeStepsData>> {
  const userId = await getCurrentUserId();
  const parsed = mergeStepsInput.safeParse(input);
  if (!parsed.success) return invalid({}, "There's nothing to merge: it takes two or more step entries.");
  try {
    const today = await getLatestAllowedLogDate();
    const merged = await mergeStepEntriesCore(userId, parsed.data, today);
    revalidateHealth();
    return {
      ok: true,
      data: {
        id: merged.id,
        steps: merged.steps,
        count: merged.merged.length,
        undoToken: createActivityUndoToken(
          { userId, restore: merged.merged.map(toDeletedActivity), remove: merged.id },
          undoSecret(),
        ),
      },
    };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function restoreActivity(undoToken: string): Promise<HealthActionResult> {
  const userId = await getCurrentUserId();
  const payload = verifyActivityUndoToken(undoToken, userId, undoSecret());
  if (!payload) return invalid({}, "That can no longer be undone.");
  try {
    await restoreActivityCore(userId, payload);
  } catch (error) {
    return fromMutationError(error);
  }
  revalidateHealth();
  return { ok: true, data: undefined };
}
