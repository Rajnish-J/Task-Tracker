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
  HEALTH_GOAL_VALUES,
  HEALTH_LIMITS,
  SEX_VALUES,
  UNIT_SYSTEM_VALUES,
  WEEKLY_RATE_VALUES,
  type HealthGoal,
  type Sex,
} from "./constants";
import { isIsoDate } from "./dates";

// Zod schemas for every health profile / body-metric form. They accept raw
// FormData strings (blank optional fields become null) and are shared by the
// client forms (inline errors before submit) and the server actions (the
// authoritative check). Bounds come from HEALTH_LIMITS.
//
// Schemas that depend on the calendar take `today` (YYYY-MM-DD) so the server
// and tests never read the clock implicitly.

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

// A log date that is a real calendar day and not after `latest`.
export function logDateField(latest: string) {
  return z
    .string({ error: "Choose a date." })
    .trim()
    .refine(isIsoDate, "Choose a valid date.")
    .refine((value) => value <= latest, "The date can't be in the future.");
}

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
  return z.preprocess(
    toNumber,
    z
      .number({ error: `Enter a ${label}.` })
      .int(`Use a whole number for the ${label}.`)
      .positive(`The ${label} must be more than 0.`)
      .max(max, `The ${label} can't be more than ${max.toLocaleString("en-US")} ${unit}.`),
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

export function onboardingSchema(today: string) {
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

export type OnboardingValues = z.output<ReturnType<typeof onboardingSchema>>;

// ---------------------------------------------------------------------------
// Body metrics
// ---------------------------------------------------------------------------

export function bodyMetricSchema(latestLogDate: string) {
  return z.object({
    logDate: logDateField(latestLogDate),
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

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export type FieldErrors = Record<string, string>;

// First message per top-level field, for inline form errors.
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

export function formDataToObject(formData: FormData): Record<string, FormDataEntryValue> {
  const out: Record<string, FormDataEntryValue> = {};
  for (const [key, value] of formData.entries()) {
    if (!(key in out)) out[key] = value;
  }
  return out;
}
