import {
  calculateHealthTargets,
  HEALTH_TARGET_KEYS,
  HealthCalculationError,
  type HealthTargetKey,
  type TargetCalculation,
} from "@/lib/health/calculations";
import type { ActivityLevel, HealthGoal, Sex } from "@/lib/health/constants";
import {
  aboutYouSchema,
  activityStepSchema,
  goalStepSchema,
  goalWeightIssue,
  ONBOARDING_STEP_FIELDS,
  targetsSchemaFor,
  toFieldErrors,
  type FieldErrors,
  type OnboardingStep,
} from "@/lib/health/validation";

export const STEPS: { key: OnboardingStep; title: string; description: string }[] = [
  { key: "about", title: "About you", description: "These set your baseline energy needs." },
  { key: "goal", title: "Your goal", description: "Where you want your weight to go, and how fast." },
  { key: "activity", title: "Activity", description: "How active a typical week is for you." },
  { key: "targets", title: "Daily targets", description: "Calculated from your answers. Adjust any of them." },
];

export type OnboardingValues = {
  dateOfBirth: string;
  sex: Sex | "";
  heightCm: string;
  currentWeightKg: string;
  goal: HealthGoal | "";
  targetWeightKg: string;
  weeklyRateKg: string;
  activityLevel: ActivityLevel | "";
} & Record<HealthTargetKey, string>;

export function emptyValues(): OnboardingValues {
  const targets = Object.fromEntries(HEALTH_TARGET_KEYS.map((k) => [k, ""])) as Record<HealthTargetKey, string>;
  return { dateOfBirth: "", sex: "", heightCm: "", currentWeightKg: "", goal: "", targetWeightKg: "", weeklyRateKg: "0.5", activityLevel: "", ...targets };
}

// The same calculation the web wizard runs; null while the answers are incomplete or out of range.
export function calculate(values: OnboardingValues, today: string): TargetCalculation | null {
  if (!values.sex || !values.goal || !values.activityLevel) return null;
  try {
    return calculateHealthTargets(
      {
        dateOfBirth: values.dateOfBirth || null,
        sex: values.sex,
        heightCm: Number(values.heightCm),
        currentWeightKg: values.currentWeightKg ? Number(values.currentWeightKg) : null,
        targetWeightKg: values.targetWeightKg ? Number(values.targetWeightKg) : null,
        activityLevel: values.activityLevel,
        goal: values.goal,
        weeklyRateKg: Number(values.weeklyRateKg) || 0,
      },
      today,
    );
  } catch (e) {
    if (e instanceof HealthCalculationError) return null;
    throw e;
  }
}

export function targetValues(calc: TargetCalculation): Record<HealthTargetKey, string> {
  return Object.fromEntries(HEALTH_TARGET_KEYS.map((k) => [k, String(calc[k])])) as Record<HealthTargetKey, string>;
}

// Field errors for one step, from the schemas the web wizard and the server use.
export function validateStep(index: number, values: OnboardingValues, today: string): FieldErrors {
  const key = STEPS[index].key;
  if (key === "about") {
    const r = aboutYouSchema(today).safeParse(values);
    return r.success ? {} : toFieldErrors(r.error);
  }
  if (key === "goal") {
    const r = goalStepSchema.safeParse(values);
    if (!r.success) return toFieldErrors(r.error);
    const issue = goalWeightIssue(r.data.goal, Number(values.currentWeightKg), r.data.targetWeightKg as number | null);
    return issue ? { targetWeightKg: issue } : {};
  }
  if (key === "activity") {
    const r = activityStepSchema.safeParse(values);
    return r.success ? {} : toFieldErrors(r.error);
  }
  const r = targetsSchemaFor((values.sex || "other") as Sex).safeParse(values);
  return r.success ? {} : toFieldErrors(r.error);
}

// The step a server-side field error belongs to, so the wizard can jump back to it.
export function stepOfField(field: string): number {
  const i = STEPS.findIndex((s) => (ONBOARDING_STEP_FIELDS[s.key] as readonly string[]).includes(field));
  return i === -1 ? STEPS.length - 1 : i;
}
