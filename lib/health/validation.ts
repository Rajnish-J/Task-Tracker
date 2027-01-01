import { z } from "zod";

import {
  calculateAge,
  calorieFloor,
  HEALTH_TARGET_KEYS,
  HealthCalculationError,
  isAgeInRange,
  type HealthTargetKey,
} from "./calculations";
import {
  ACTIVITY_LEVEL_VALUES,
  HEALTH_RANGE_VALUES,
  ACTIVITY_TYPE_VALUES,
  FOOD_BASE_UNIT_VALUES,
  FOOD_CATEGORY_VALUES,
  FOOD_DIET_VALUES,
  FOOD_ENTRY_UNIT_VALUES,
  HEALTH_GOAL_VALUES,
  HEALTH_LIMITS,
  INTENSITY_VALUES,
  isStepActivityType,
  MEAL_TYPE_VALUES,
  SEX_VALUES,
  UNIT_SYSTEM_VALUES,
  WEEKLY_RATE_VALUES,
  type HealthGoal,
  type Sex,
} from "./constants";
import { checkActivityConsistency } from "./activity";
import { addDaysIso, isIsoDate } from "./dates";
import { logDateIssue } from "./rules";
import type { FieldErrors } from "./errors";
import { normalizeFoodName, pieceLabel } from "./food-text";
import { NUTRIENT_KEYS, NUTRIENTS, type NutrientKey, type Nutrients } from "./nutrients";

// The health schema catalog (spec 10 HT-VALID-01): every health input is
// parsed here, and nowhere else. The client forms run the same schemas before
// submitting (fast inline errors) and the server actions run them again (the
// authoritative check). Bounds come from HEALTH_LIMITS.
//
// - FormData numbers arrive as strings: they go through Number(), never
//   parseFloat, so "12abc" is rejected rather than read as 12.
// - Blank optional fields ("") become null/undefined before the range checks.
// - Object schemas strip unknown keys (a stray `userId` is dropped, never
//   read). JSON payloads, which the app builds itself, are .strict(): an
//   unknown key there means a bug or a forged request.
// - Schemas that depend on the calendar take `today` (YYYY-MM-DD) so the
//   server and tests never read the clock implicitly.

// ---------------------------------------------------------------------------
// Field builders
// ---------------------------------------------------------------------------

function toNumber(value: unknown): unknown {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed === "" ? undefined : Number(trimmed);
  }
  return value;
}

function toNullableNumber(value: unknown): unknown {
  if (value === undefined || value === null) return null;
  if (typeof value === "string" && value.trim() === "") return null;
  return toNumber(value);
}

function hasAtMostOneDecimal(value: number): boolean {
  return Math.abs(value * 10 - Math.round(value * 10)) < 1e-6;
}

function bounded(label: string, unit: string, { min, max }: { min: number; max: number }) {
  return z
    .number({ error: `Enter ${label} as a number.` })
    .min(min, `${capitalize(label)} must be between ${min} and ${max} ${unit}.`)
    .max(max, `${capitalize(label)} must be between ${min} and ${max} ${unit}.`);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function requiredMeasure(label: string, unit: string, range: { min: number; max: number }) {
  return z.preprocess(
    toNumber,
    bounded(label, unit, range).refine(hasAtMostOneDecimal, `Use at most one decimal for ${label}.`),
  );
}

function optionalMeasure(label: string, unit: string, range: { min: number; max: number }) {
  return z.preprocess(
    toNullableNumber,
    bounded(label, unit, range).refine(hasAtMostOneDecimal, `Use at most one decimal for ${label}.`).nullable(),
  );
}

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

// A real calendar day as YYYY-MM-DD (2026-02-30 is rejected).
export const isoDateSchema = z
  .string({ error: "Choose a date." })
  .trim()
  .refine(isIsoDate, "Choose a valid date.");

// A row id. Health rows use cuid2 ids (lowercase letters and digits); the
// shape check keeps arbitrary strings out of queries, and the mutation's
// user-scoped lookup does the real ownership check.
export function cuidSchema(message = "That entry no longer exists.") {
  return z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(64, message)
    .regex(/^[a-z0-9]+$/, message);
}

// A FormData number above 0.
export function positiveNumberSchema(label: string) {
  return z.preprocess(
    toNumber,
    z
      .number({ error: `Enter ${label} as a number.` })
      .refine(Number.isFinite, `Enter ${label} as a number.`)
      .positive(`${capitalize(label)} must be more than 0.`),
  );
}

// A FormData number within an inclusive range.
export function boundedNumberSchema(label: string, unit: string, range: { min: number; max: number }) {
  return z.preprocess(toNumber, bounded(label, unit, range));
}

function enumField<const T extends readonly [string, ...string[]]>(values: T, message: string) {
  return z.enum(values, { error: message });
}

const optionalNotes = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value ?? null),
  z
    .string()
    .trim()
    .max(HEALTH_LIMITS.notesMaxLength, `Keep notes under ${HEALTH_LIMITS.notesMaxLength} characters.`)
    .nullable(),
);

export const heightField = requiredMeasure("height", "cm", HEALTH_LIMITS.heightCm);
export const weightField = requiredMeasure("weight", "kg", HEALTH_LIMITS.weightKg);
export const optionalTargetWeightField = optionalMeasure("target weight", "kg", HEALTH_LIMITS.targetWeightKg);
export const sexField = enumField(SEX_VALUES, "Choose an option.");
export const goalField = enumField(HEALTH_GOAL_VALUES, "Choose a goal.");
export const activityLevelField = enumField(ACTIVITY_LEVEL_VALUES, "Choose an activity level.");

export const weeklyRateField = z.preprocess(
  toNumber,
  z
    .number({ error: "Choose a weekly rate." })
    .refine(
      (value) => (WEEKLY_RATE_VALUES as readonly number[]).includes(value),
      "Choose a weekly rate.",
    ),
);

// A date of birth implying an age of 13–120 on `today`.
export function dateOfBirthField(today: string) {
  return z
    .string({ error: "Enter your date of birth." })
    .trim()
    .min(1, "Enter your date of birth.")
    .refine(isIsoDate, "Enter a valid date of birth.")
    .superRefine((value, ctx) => {
      if (!isIsoDate(value)) return;
      let age: number;
      try {
        age = calculateAge(value, today);
      } catch (error) {
        if (error instanceof HealthCalculationError) {
          ctx.addIssue({ code: "custom", message: error.message });
          return;
        }
        throw error;
      }
      if (!isAgeInRange(age)) {
        ctx.addIssue({
          code: "custom",
          message: `You must be between ${HEALTH_LIMITS.ageYears.min} and ${HEALTH_LIMITS.ageYears.max} years old.`,
        });
      }
    });
}

// A log date that is a real calendar day, not after `latest` and at most
// HEALTH_LIMITS.logDateMaxYearsBack years before it.
export function logDateField(latest: string) {
  return z
    .string({ error: "Choose a date." })
    .trim()
    .superRefine((value, ctx) => {
      const issue = logDateIssue(value, latest);
      if (issue) ctx.addIssue({ code: "custom", message: issue });
    });
}

// An optional "HH:mm" time of day for a log (spec 11 HT-FIX-01). Blank means
// "now" (or noon on a past day); whether it is in the future is checked
// against the user's clock in the action (lib/health/log-time.ts).
export const logTimeField = z.preprocess(
  (value) => (value === null || (typeof value === "string" && value.trim() === "") ? undefined : value),
  z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a time like 08:30.")
    .optional(),
);

// ---------------------------------------------------------------------------
// Cross-field rules
// ---------------------------------------------------------------------------

// Lose/gain need a target on the right side of the current weight. Maintain
// may keep a target (it's shown, not used for the delta).
export function goalWeightIssue(
  goal: HealthGoal,
  currentWeightKg: number | null,
  targetWeightKg: number | null,
): string | null {
  if (goal === "maintain") return null;
  if (targetWeightKg === null) return "Enter a target weight for this goal.";
  if (currentWeightKg === null) return null;
  if (goal === "lose" && targetWeightKg >= currentWeightKg) {
    return "To lose weight, the target must be below your current weight.";
  }
  if (goal === "gain" && targetWeightKg <= currentWeightKg) {
    return "To gain weight, the target must be above your current weight.";
  }
  return null;
}

export function calorieFloorIssue(calorieTarget: number, sex: Sex): string | null {
  const floor = calorieFloor(sex);
  return calorieTarget < floor ? `For safety the calorie target can't be below ${floor.toLocaleString("en-US")} kcal.` : null;
}

// ---------------------------------------------------------------------------
// Targets
// ---------------------------------------------------------------------------

const TARGET_LABELS: Record<HealthTargetKey, [label: string, unit: string]> = {
  calorieTarget: ["calorie target", "kcal"],
  proteinTargetG: ["protein target", "g"],
  carbTargetG: ["carb target", "g"],
  fatTargetG: ["fat target", "g"],
  fiberTargetG: ["fiber target", "g"],
  sugarLimitG: ["sugar limit", "g"],
  waterTargetMl: ["water target", "ml"],
  stepTarget: ["step target", "steps"],
};

function targetField(key: HealthTargetKey) {
  const [label, unit] = TARGET_LABELS[key];
  const max = HEALTH_LIMITS.maxTargets[key];
  const min = HEALTH_LIMITS.minTargets[key];
  const number = z
    .number({ error: `Enter a ${label}.` })
    .int(`Use a whole number for the ${label}.`)
    .positive(`The ${label} must be more than 0.`)
    .max(max, `The ${label} can't be more than ${max.toLocaleString("en-US")} ${unit}.`);
  return z.preprocess(
    toNumber,
    min === undefined ? number : number.min(min, `The ${label} must be at least ${min.toLocaleString("en-US")} ${unit}.`),
  );
}

const targetsShape = Object.fromEntries(HEALTH_TARGET_KEYS.map((key) => [key, targetField(key)])) as {
  [K in HealthTargetKey]: ReturnType<typeof targetField>;
};

export const targetsSchema = z.object(targetsShape);

// Targets for a known sex: the calorie target must respect its floor.
export function targetsSchemaFor(sex: Sex) {
  return targetsSchema.superRefine((values, ctx) => {
    const issue = calorieFloorIssue(values.calorieTarget as number, sex);
    if (issue) ctx.addIssue({ code: "custom", path: ["calorieTarget"], message: issue });
  });
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export function aboutYouSchema(today: string) {
  return z.object({
    dateOfBirth: dateOfBirthField(today),
    sex: sexField,
    heightCm: heightField,
    currentWeightKg: weightField,
  });
}

export const goalStepSchema = z.object({
  goal: goalField,
  targetWeightKg: optionalTargetWeightField,
  weeklyRateKg: weeklyRateField,
});

export const activityStepSchema = z.object({
  activityLevel: activityLevelField,
});

export const ONBOARDING_STEP_FIELDS = {
  about: ["dateOfBirth", "sex", "heightCm", "currentWeightKg"],
  goal: ["goal", "targetWeightKg", "weeklyRateKg"],
  activity: ["activityLevel"],
  targets: HEALTH_TARGET_KEYS,
} as const;

export type OnboardingStep = keyof typeof ONBOARDING_STEP_FIELDS;

export function saveOnboardingSchema(today: string) {
  return aboutYouSchema(today)
    .extend(goalStepSchema.shape)
    .extend(activityStepSchema.shape)
    .extend(targetsShape)
    .superRefine((values, ctx) => {
      const goalIssue = goalWeightIssue(
        values.goal,
        values.currentWeightKg as number,
        values.targetWeightKg as number | null,
      );
      if (goalIssue) ctx.addIssue({ code: "custom", path: ["targetWeightKg"], message: goalIssue });
      const floorIssue = calorieFloorIssue(values.calorieTarget as number, values.sex);
      if (floorIssue) ctx.addIssue({ code: "custom", path: ["calorieTarget"], message: floorIssue });
    });
}

export type OnboardingValues = z.output<ReturnType<typeof saveOnboardingSchema>>;

// ---------------------------------------------------------------------------
// Body metrics
// ---------------------------------------------------------------------------

export function bodyMetricSchema(latestLogDate: string) {
  return z.object({
    logDate: logDateField(latestLogDate),
    time: logTimeField,
    weightKg: weightField,
    bodyFatPct: optionalMeasure("body fat", "%", HEALTH_LIMITS.bodyFatPct),
    waistCm: optionalMeasure("waist", "cm", HEALTH_LIMITS.circumferenceCm),
    chestCm: optionalMeasure("chest", "cm", HEALTH_LIMITS.circumferenceCm),
    hipCm: optionalMeasure("hip", "cm", HEALTH_LIMITS.circumferenceCm),
    notes: optionalNotes,
  });
}

export type BodyMetricValues = z.output<ReturnType<typeof bodyMetricSchema>>;

// ---------------------------------------------------------------------------
// Settings sections
// ---------------------------------------------------------------------------

export const HEALTH_SETTINGS_SECTIONS = ["profile", "goal", "activity", "targets", "units"] as const;
export type HealthSettingsSection = (typeof HEALTH_SETTINGS_SECTIONS)[number];

export function profileSettingsSchema(today: string) {
  return z.object({
    dateOfBirth: dateOfBirthField(today),
    sex: sexField,
    heightCm: heightField,
  });
}

export const goalSettingsSchema = goalStepSchema;
export const activitySettingsSchema = activityStepSchema;
export const unitSettingsSchema = z.object({
  unitSystem: enumField(UNIT_SYSTEM_VALUES, "Choose a unit system."),
});

export const settingsSectionSchema = enumField(HEALTH_SETTINGS_SECTIONS, "Unknown settings section.");

// One settings form posts one section, named by its hidden "section" field.
// Targets need the stored sex for the calorie floor.
export function updateHealthSettingsSchema(today: string, sex: Sex) {
  const section = <const S extends HealthSettingsSection>(name: S) => z.literal(name, { error: "Unknown settings section." });
  return z.discriminatedUnion(
    "section",
    [
      profileSettingsSchema(today).extend({ section: section("profile") }),
      goalSettingsSchema.extend({ section: section("goal") }),
      activitySettingsSchema.extend({ section: section("activity") }),
      targetsSchemaFor(sex).safeExtend({ section: section("targets") }),
      unitSettingsSchema.extend({ section: section("units") }),
    ],
    { error: "Unknown settings section." },
  );
}

export type UpdateHealthSettingsValues = z.output<ReturnType<typeof updateHealthSettingsSchema>>;

// ---------------------------------------------------------------------------
// Foods (spec 4): one schema for import rows and the custom-food form
// ---------------------------------------------------------------------------

const FOOD = HEALTH_LIMITS.food;

function optionalText(label: string, max: number) {
  return z.preprocess(
    (value) => (value === undefined || value === null || (typeof value === "string" && value.trim() === "") ? null : value),
    z
      .string({ error: `${capitalize(label)} must be text.` })
      .trim()
      .max(max, `Keep the ${label} under ${max} characters.`)
      .nullable(),
  );
}

function nutrientField(key: NutrientKey) {
  const { label, unit, max } = NUTRIENTS[key];
  const number = z
    .number({
      error: (issue) =>
        issue.input === undefined || issue.input === null
          ? `${label} ${label.endsWith("s") ? "are" : "is"} required.`
          : `Enter ${label.toLowerCase()} as a number.`,
    })
    .min(0, `${label} can't be negative.`)
    .max(max, `${label} can't be more than ${max.toLocaleString("en-US")} ${unit} per 100 g/ml.`);
  // Calories are required; other nutrients may be blank, which means 0 (the
  // columns are NOT NULL DEFAULT 0).
  if (key === "calories") return z.preprocess(toNumber, number);
  return z.preprocess((value) => toNumber(value) ?? 0, number);
}

const nutrientShape = Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, nutrientField(key)])) as {
  [K in NutrientKey]: ReturnType<typeof nutrientField>;
};

export const foodItemSchema = z
  .object({
    name: z
      .string({ error: "Name is required." })
      .trim()
      .min(1, "Name is required.")
      .max(FOOD.nameMaxLength, `Keep the name under ${FOOD.nameMaxLength} characters.`)
      .refine((value) => normalizeFoodName(value).length > 0, "Name needs at least one letter or digit."),
    brand: optionalText("brand", FOOD.brandMaxLength),
    category: z.preprocess(
      (value) => (value === undefined || value === null || value === "" ? "other" : value),
      enumField(FOOD_CATEGORY_VALUES, "Choose a category."),
    ),
    cuisine: z.preprocess(
      (value) => (typeof value === "string" && value.trim() !== "" ? value.trim().toLowerCase() : "indian"),
      z.string().max(FOOD.cuisineMaxLength, `Keep the cuisine under ${FOOD.cuisineMaxLength} characters.`),
    ),
    baseUnit: enumField(FOOD_BASE_UNIT_VALUES, "Base unit must be g or ml."),
    servingLabel: optionalText("serving label", FOOD.servingLabelMaxLength),
    servingSizeG: z.preprocess(
      toNullableNumber,
      z
        .number({ error: "Enter the serving size as a number." })
        .min(FOOD.servingSize.min, "Serving size must be more than 0.")
        .max(FOOD.servingSize.max, `Serving size can't be more than ${FOOD.servingSize.max.toLocaleString("en-US")}.`)
        .nullable(),
    ),
    ...nutrientShape,
    source: optionalText("source", FOOD.sourceMaxLength),
    sourceRef: optionalText("source reference", FOOD.sourceMaxLength),
    aliases: z
      .array(z.string().trim().min(1).max(FOOD.aliasMaxLength, `Keep each alias under ${FOOD.aliasMaxLength} characters.`))
      .max(FOOD.maxAliases, `Use at most ${FOOD.maxAliases} aliases.`)
      .default([]),
    diet: z.preprocess(
      (value) => (value === undefined || value === null || value === "" ? null : value),
      enumField(FOOD_DIET_VALUES, "Diet must be veg or non-veg.").nullable(),
    ),
    // Named portions; the first one is also stored as servingLabel/servingSizeG.
    servings: z
      .array(
        z.object({
          label: z
            .string({ error: "Each serving needs a label." })
            .trim()
            .min(1, "Each serving needs a label.")
            .max(FOOD.servingLabelMaxLength, `Keep each serving label under ${FOOD.servingLabelMaxLength} characters.`),
          amountG: z
            .number({ error: "Each serving needs an amount." })
            .min(FOOD.servingSize.min, "Serving amounts must be more than 0.")
            .max(FOOD.servingSize.max, `Serving amounts can't be more than ${FOOD.servingSize.max.toLocaleString("en-US")}.`),
        }),
        { error: "Servings must be a list." },
      )
      .max(FOOD.maxServings, `Use at most ${FOOD.maxServings} servings.`)
      .nullable()
      .default(null),
    // Nutrients the source actually gave a value for; null means all of them.
    // Kept in NUTRIENT_KEYS order, without duplicates; calories always count.
    providedNutrients: z
      .array(z.enum(NUTRIENT_KEYS))
      .nullable()
      .default(null)
      .transform((keys) => (keys === null ? null : NUTRIENT_KEYS.filter((key) => key === "calories" || keys.includes(key)))),
  })
  .superRefine((values, ctx) => {
    const n = values as unknown as Nutrients;
    if (n.sugarG > n.carbsG + FOOD.epsilonG) {
      ctx.addIssue({ code: "custom", path: ["sugarG"], message: "Sugar can't be more than total carbs." });
    }
    if (n.saturatedFatG + n.transFatG > n.fatG + FOOD.epsilonG) {
      ctx.addIssue({
        code: "custom",
        path: ["saturatedFatG"],
        message: "Saturated + trans fat can't be more than total fat.",
      });
    }
  });

export type FoodItemValues = z.output<typeof foodItemSchema>;

// The food form (create or edit). Aliases arrive as one comma-separated field
// and servings as JSON in one hidden field; the first serving becomes the
// piece size. A blank nutrient field means "no data": it's stored as 0 but
// left out of providedNutrients, so the food's page hides it. Source and owner
// are never read from the form.
export function parseFoodForm(raw: Record<string, unknown>) {
  const aliases =
    typeof raw.aliases === "string" ? raw.aliases.split(/[,;|]/).map((alias) => alias.trim()).filter(Boolean) : [];

  let servings: unknown = null;
  if (typeof raw.servings === "string" && raw.servings.trim() !== "") {
    try {
      const list: unknown = JSON.parse(raw.servings);
      servings = Array.isArray(list)
        ? list
            .map((item) => {
              const record = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
              return {
                label: typeof record.label === "string" ? record.label : "",
                amountG: toNumber(record.amountG),
              };
            })
            // A row left completely empty is ignored, not an error.
            .filter((item) => item.label.trim() !== "" || item.amountG !== undefined)
        : list;
    } catch {
      servings = "invalid";
    }
  }
  const first = Array.isArray(servings) ? (servings[0] as { label: string; amountG: unknown } | undefined) : undefined;

  const providedNutrients = NUTRIENT_KEYS.filter((key) => {
    const value = raw[key];
    return typeof value === "string" ? value.trim() !== "" : value !== undefined && value !== null;
  });

  return foodItemSchema.safeParse({
    ...raw,
    aliases,
    servings: Array.isArray(servings) && servings.length === 0 ? null : servings,
    servingLabel: first ? pieceLabel(first.label) : null,
    servingSizeG: first ? first.amountG : null,
    providedNutrients,
    source: null,
    sourceRef: null,
  });
}

// A food whose every nutrient is 0 is allowed but probably a data mistake.
export function hasAllZeroNutrients(values: Partial<Record<NutrientKey, unknown>>): boolean {
  return NUTRIENT_KEYS.every((key) => !values[key]);
}

// ---------------------------------------------------------------------------
// Meal logs and food entries (spec 5 HT-NUTRI-07)
// ---------------------------------------------------------------------------
//
// The composer posts one meal: date, meal type, notes, and its rows as JSON in
// a single `entries` field. A row carries only a food id, a quantity and a
// unit (plus ids for edit mode). Nutrients come from the catalog row; only a
// quick-added food, which has none, brings its own per-100 values.
// Whether the unit suits the food (ml vs g, piece needs a serving size) needs
// the catalog row, so the server checks it in computeEntrySnapshot and the
// client in FoodQuantityInput.

const NUTRITION = HEALTH_LIMITS.nutrition;
const QUANTITY = HEALTH_LIMITS.food.quantity;

const idField = cuidSchema;

const quantityField = z.preprocess(
  toNumber,
  z
    .number({ error: "Enter a quantity." })
    .refine(Number.isFinite, "Enter a quantity.")
    .min(QUANTITY.min, "Enter a quantity above 0.")
    .max(QUANTITY.max, "That quantity is too large."),
);

const entryUnitField = enumField(FOOD_ENTRY_UNIT_VALUES, "Choose g, ml or piece.");
const mealTypeField = enumField(MEAL_TYPE_VALUES, "Choose a meal.");

export const mealTypeSchema = mealTypeField;

export const foodEntrySchema = z
  .object({
    // The composer's temporary row key (crypto.randomUUID()).
    rowId: z.string().trim().max(64).optional(),
    // Set in edit mode for rows that already exist.
    entryId: idField("That entry no longer exists.").optional(),
    // Required for a new row. An existing row whose food has left the catalog
    // has none; only its quantity can change.
    foodItemId: idField("Pick a food.").optional(),
    // A quick-added food (lib/health/quick-food.ts): logged with its own
    // values, per 100 g/ml, and no catalog row. New rows only.
    quickFood: foodItemSchema.optional(),
    quantity: quantityField,
    unit: entryUnitField,
  })
  .strict()
  .refine((row) => row.entryId !== undefined || row.foodItemId !== undefined || row.quickFood !== undefined, {
    path: ["foodItemId"],
    message: "Pick a food.",
  })
  .refine((row) => row.quickFood === undefined || (row.entryId === undefined && row.foodItemId === undefined), {
    path: ["quickFood"],
    message: "A quick food can't also be a catalog food.",
  });

export type FoodEntryValues = z.output<typeof foodEntrySchema>;

const mealNotes = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value ?? null),
  z
    .string()
    .trim()
    .max(NUTRITION.notesMaxLength, `Keep notes under ${NUTRITION.notesMaxLength} characters.`)
    .nullable(),
);

function parseJsonField(value: unknown): unknown {
  if (typeof value !== "string") return value;
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
}

const entriesField = z.preprocess(
  parseJsonField,
  z
    .array(foodEntrySchema, { error: "Pick at least one food." })
    .min(1, "Pick at least one food.")
    .max(NUTRITION.maxEntriesPerMeal, `A meal can have at most ${NUTRITION.maxEntriesPerMeal} foods.`)
    .superRefine((rows, ctx) => {
      const seen = new Set<string>();
      for (const row of rows) {
        const key = row.entryId ? `entry:${row.entryId}` : row.rowId ? `row:${row.rowId}` : null;
        if (!key) continue;
        if (seen.has(key)) {
          ctx.addIssue({ code: "custom", message: "The same row was sent twice. Reload and try again." });
          return;
        }
        seen.add(key);
      }
    }),
);

// `latestLogDate` is today in the user's timezone: dates compare as strings.
export function mealLogSchema(latestLogDate: string) {
  return z.object({
    // Present when editing an existing meal.
    mealLogId: idField("That meal no longer exists.").optional(),
    logDate: logDateField(latestLogDate),
    time: logTimeField,
    mealType: mealTypeField,
    notes: mealNotes,
    entries: entriesField,
  });
}

export type MealLogValues = z.output<ReturnType<typeof mealLogSchema>>;

// "Repeat yesterday" (spec 9 HT-ADD-04): copy every meal of `fromDate` to
// `toDate`. Neither may be in the future, the source must come before the
// target and be at most 7 days back. `confirm` allows adding to a day that
// already has meals.
export function repeatMealsSchema(latestLogDate: string) {
  const maxDaysBack = HEALTH_LIMITS.nutrition.repeatMaxDaysBack;
  return z
    .object({
      fromDate: logDateField(latestLogDate),
      toDate: logDateField(latestLogDate),
      confirm: z.boolean().default(false),
    })
    .strict()
    .superRefine((values, ctx) => {
      if (values.fromDate >= values.toDate) {
        ctx.addIssue({ code: "custom", path: ["fromDate"], message: "Copy from a day before the one you're adding to." });
      } else if (values.fromDate < addDaysIso(latestLogDate, -maxDaysBack)) {
        ctx.addIssue({
          code: "custom",
          path: ["fromDate"],
          message: `You can repeat meals from the last ${maxDaysBack} days only.`,
        });
      }
    });
}

export type RepeatMealsValues = z.output<ReturnType<typeof repeatMealsSchema>>;

// The compact row editor: quantity, unit and (to move it) the meal type.
export const updateFoodEntrySchema = z.object({
  entryId: idField("That entry no longer exists."),
  quantity: quantityField,
  unit: entryUnitField,
  mealType: mealTypeField,
});

export type UpdateFoodEntryValues = z.output<typeof updateFoodEntrySchema>;

// ---------------------------------------------------------------------------
// Water (spec 6 HT-WATER-01/04)
// ---------------------------------------------------------------------------
//
// One drink is a whole number of ml from 1 to 5,000. The daily cap needs the
// day's total, so it is checked in the mutation (lib/health/water.ts), not here.

const WATER = HEALTH_LIMITS.water;
const waterAmountMessage = `Enter an amount from ${WATER.entryMl.min} to ${WATER.entryMl.max.toLocaleString("en-US")} ml.`;

const waterAmountField = z.preprocess(
  toNumber,
  z
    .number({ error: "Enter an amount in ml." })
    .refine(Number.isFinite, "Enter an amount in ml.")
    .refine(Number.isInteger, "Use whole millilitres.")
    .min(WATER.entryMl.min, waterAmountMessage)
    .max(WATER.entryMl.max, waterAmountMessage),
);

// `latestLogDate` is the latest date a write may use and `today` the user's
// today (they differ only before the timezone cookie exists). A missing date
// means today; past dates are a backfill.
export function waterLogSchema(latestLogDate: string, today: string = latestLogDate) {
  return z.object({
    amountMl: waterAmountField,
    logDate: z.preprocess(
      (value) => (value === undefined || value === null || (typeof value === "string" && value.trim() === "") ? today : value),
      logDateField(latestLogDate),
    ),
    time: logTimeField,
  });
}

export type WaterLogValues = z.output<ReturnType<typeof waterLogSchema>>;

// Editing a drink changes its amount only.
export const updateWaterSchema = z.object({
  id: idField("That entry no longer exists."),
  amountMl: waterAmountField,
});

export type UpdateWaterValues = z.output<typeof updateWaterSchema>;

// The custom amount and edit inputs: the same bounds in steps of 50 ml. The
// server accepts any whole amount from 1 to 5,000 ml; the step is a UI rule.
export const customWaterAmountSchema = waterAmountField.refine(
  (value) => typeof value === "number" && value % WATER.customStepMl === 0,
  `Use steps of ${WATER.customStepMl} ml.`,
);

// ---------------------------------------------------------------------------
// Activity (spec 7)
// ---------------------------------------------------------------------------

const ACTIVITY = HEALTH_LIMITS.activity;

function formatBound(value: number): string {
  return value.toLocaleString("en-US");
}

// A whole number in range, or null when blank. Decimals are rounded, never
// stored ("1,000.4 steps" is 1,000 steps).
function optionalWholeField(label: string, unit: string, { min, max }: { min: number; max: number }) {
  const message = `${capitalize(label)} must be between ${formatBound(min)} and ${formatBound(max)}${unit ? ` ${unit}` : ""}.`;
  return z.preprocess(
    toNullableNumber,
    z
      .number({ error: `Enter ${label} as a number.` })
      .refine(Number.isFinite, `Enter ${label} as a number.`)
      .transform((value) => Math.round(value))
      .pipe(z.number().min(min, message).max(max, message))
      .nullable(),
  );
}

const activityDistanceField = z.preprocess(
  toNullableNumber,
  z
    .number({ error: "Enter the distance as a number." })
    .refine(Number.isFinite, "Enter the distance as a number.")
    .min(ACTIVITY.distanceKm.min, `Distance must be between 0 and ${ACTIVITY.distanceKm.max} km.`)
    .max(ACTIVITY.distanceKm.max, `Distance must be between 0 and ${ACTIVITY.distanceKm.max} km.`)
    .transform((value) => Math.round(value * 100) / 100)
    .nullable(),
);

const activityNotesField = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? null : value ?? null),
  z
    .string()
    .trim()
    .max(ACTIVITY.notesMaxLength, `Keep notes under ${ACTIVITY.notesMaxLength} characters.`)
    .nullable(),
);

// FormData checkboxes post "on"; the client also sends "true"/"false".
const flagField = z.preprocess(
  (value) => value === true || value === "true" || value === "on" || value === "1",
  z.boolean(),
);

export const ACTIVITY_REQUIRED_MESSAGES = {
  stepsOrDuration: "Enter steps or a duration.",
  duration: "Enter how long the workout lasted.",
  otherNotes: "Add a note so you know what this was.",
} as const;

// One activity entry: steps-only walks and timed workouts alike. The fields a
// type uses (spec 7 HT-ACT-01):
//   walking / jogging / running  steps and/or a duration (at least one)
//   cycling, gym, yoga, swimming a duration (steps are allowed but optional)
//   other                        a duration and a note saying what it was
// `caloriesBurned` is a manual override; leave it blank for the estimate.
// `estimateFromSteps` asks for a burn estimate on a steps-only entry.
export function activityLogSchema(latestLogDate: string, today: string = latestLogDate) {
  return z
    .object({
      id: idField("That entry no longer exists.").optional(),
      logDate: z.preprocess(
        (value) => (value === undefined || value === null || (typeof value === "string" && value.trim() === "") ? today : value),
        logDateField(latestLogDate),
      ),
      time: logTimeField,
      type: enumField(ACTIVITY_TYPE_VALUES, "Choose an activity type."),
      steps: optionalWholeField("steps", "", ACTIVITY.steps),
      durationMin: optionalWholeField("duration", "minutes", ACTIVITY.durationMin),
      distanceKm: activityDistanceField,
      // Not asked for on steps-only entries, so it defaults to moderate.
      intensity: z.preprocess(
        (value) => (value === undefined || value === null || value === "" ? "moderate" : value),
        enumField(INTENSITY_VALUES, "Choose an intensity."),
      ),
      caloriesBurned: optionalWholeField("calories burned", "kcal", ACTIVITY.caloriesBurned),
      estimateFromSteps: flagField,
      notes: activityNotesField,
    })
    .superRefine((values, ctx) => {
      const steps = values.steps ?? null;
      const duration = values.durationMin ?? null;
      if (isStepActivityType(values.type)) {
        if (steps === null && duration === null) {
          ctx.addIssue({ code: "custom", path: ["steps"], message: ACTIVITY_REQUIRED_MESSAGES.stepsOrDuration });
        }
      } else if (duration === null) {
        ctx.addIssue({ code: "custom", path: ["durationMin"], message: ACTIVITY_REQUIRED_MESSAGES.duration });
      }
      if (values.type === "other" && !values.notes) {
        ctx.addIssue({ code: "custom", path: ["notes"], message: ACTIVITY_REQUIRED_MESSAGES.otherNotes });
      }
      // Speed and cadence (HT-ACT-05). Warnings don't block; the action
      // returns them with the saved entry.
      const { errors } = checkActivityConsistency({
        type: values.type,
        steps,
        durationMin: duration,
        distanceKm: values.distanceKm ?? null,
      });
      for (const issue of errors) ctx.addIssue({ code: "custom", path: [issue.field], message: issue.message });
    });
}

export type ActivityLogValues = z.output<ReturnType<typeof activityLogSchema>>;

// Merging a day's steps-only entries (spec 7 HT-ACT-06): the day and the ids
// the user saw. The mutation re-checks every id against the user's own rows.
export const mergeStepsSchema = z
  .object({
    logDate: isoDateSchema,
    ids: z
      .array(cuidSchema(), { error: "There's nothing to merge." })
      .min(2, "There's nothing to merge: it takes two or more step entries.")
      .max(100, "That's too many entries to merge at once."),
  })
  .strict();

export type MergeStepsValues = z.output<typeof mergeStepsSchema>;

// ---------------------------------------------------------------------------
// Dashboard range (spec 8)
// ---------------------------------------------------------------------------

export const healthRangeSchema = enumField(HEALTH_RANGE_VALUES, "Choose a range.");

export type HealthRangeValue = z.output<typeof healthRangeSchema>;

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type { FieldErrors } from "./errors";

// First message per top-level field, for inline form errors.
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

// The first value of each field. React's own `$ACTION_*` keys are dropped.
export function formDataToObject(formData: FormData): Record<string, FormDataEntryValue> {
  const out: Record<string, FormDataEntryValue> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue;
    if (!(key in out)) out[key] = value;
  }
  return out;
}
