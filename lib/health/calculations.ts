import {
  ACTIVITY_LEVEL_FACTORS,
  HEALTH_LIMITS,
  type ActivityLevel,
  type ActivityType,
  type FoodBaseUnit,
  type FoodEntryUnit,
  type HealthGoal,
  type Intensity,
  type Sex,
} from "./constants";
import { parseIsoDate } from "./dates";
import { NUTRIENT_KEYS, type NutrientKey, type Nutrients } from "./nutrients";

// Target calculation engine (spec 3 §3). Pure functions only: no database, no
// clock (callers pass `today`), so onboarding, settings, the weight page and
// tests all get identical numbers.
//
//   BMR (Mifflin-St Jeor)   male   10·kg + 6.25·cm − 5·age + 5
//                           female 10·kg + 6.25·cm − 5·age − 161
//                           other  average of the two
//   TDEE                    BMR × activity factor
//   goal delta              ∓ weeklyRateKg × 7700 / 7, capped at ±1000 kcal/day
//   calorie target          clamp(TDEE + delta, sex floor, TDEE + 1000), nearest 10
//
// Grams and ml are whole numbers; calories round to the nearest 10.

export type HealthTargets = {
  calorieTarget: number;
  proteinTargetG: number;
  carbTargetG: number;
  fatTargetG: number;
  fiberTargetG: number;
  sugarLimitG: number;
  waterTargetMl: number;
  stepTarget: number;
};

export const HEALTH_TARGET_KEYS = [
  "calorieTarget",
  "proteinTargetG",
  "carbTargetG",
  "fatTargetG",
  "fiberTargetG",
  "sugarLimitG",
  "waterTargetMl",
  "stepTarget",
] as const satisfies readonly (keyof HealthTargets)[];

export type HealthTargetKey = (typeof HEALTH_TARGET_KEYS)[number];

export type TargetInput = {
  dateOfBirth: string | null;
  sex: Sex;
  heightCm: number;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  activityLevel: ActivityLevel;
  goal: HealthGoal;
  weeklyRateKg: number;
};

export type TargetCalculation = HealthTargets & {
  ageYears: number;
  // The weight the numbers were based on.
  weightKg: number;
  // True when current weight was missing and the target weight stood in.
  estimated: boolean;
  bmr: number;
  tdee: number;
  goalDeltaKcal: number;
  // TDEE + delta fell below the sex's safety floor and was raised to it.
  clampedToFloor: boolean;
  // Above HEALTH_LIMITS.calorieDisplayCap: show with a warning.
  exceedsDisplayCap: boolean;
};

export type HealthCalculationErrorCode = "invalid_dob" | "age_out_of_range" | "missing_weight";

export class HealthCalculationError extends Error {
  constructor(
    readonly code: HealthCalculationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "HealthCalculationError";
  }
}

// Whole years between `dateOfBirth` and `today` (both YYYY-MM-DD). Someone
// born on Feb 29 turns a year older on Mar 1 in non-leap years.
export function calculateAge(dateOfBirth: string, today: string): number {
  const dob = parseIsoDate(dateOfBirth);
  const now = parseIsoDate(today);
  if (!dob || !now) throw new HealthCalculationError("invalid_dob", "Enter a valid date of birth.");
  if (dob.getTime() > now.getTime()) {
    throw new HealthCalculationError("invalid_dob", "Date of birth can't be in the future.");
  }
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday =
    now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function isAgeInRange(age: number): boolean {
  return age >= HEALTH_LIMITS.ageYears.min && age <= HEALTH_LIMITS.ageYears.max;
}

// Unrounded kcal/day.
export function calculateBmr({
  sex,
  weightKg,
  heightCm,
  ageYears,
}: {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  ageYears: number;
}): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * ageYears;
  const male = base + 5;
  const female = base - 161;
  if (sex === "male") return male;
  if (sex === "female") return female;
  return (male + female) / 2;
}

// Unrounded kcal/day.
export function calculateTdee(bmr: number, activityLevel: ActivityLevel): number {
  return bmr * ACTIVITY_LEVEL_FACTORS[activityLevel];
}

// kcal/day to add to TDEE for the goal; never beyond ±maxCalorieDelta.
export function calculateGoalDelta(goal: HealthGoal, weeklyRateKg: number): number {
  if (goal === "maintain") return 0;
  const magnitude = Math.min(
    (Math.max(weeklyRateKg, 0) * HEALTH_LIMITS.kcalPerKg) / 7,
    HEALTH_LIMITS.maxCalorieDelta,
  );
  return goal === "lose" ? -magnitude : magnitude;
}

export function calorieFloor(sex: Sex): number {
  return HEALTH_LIMITS.calorieFloor[sex];
}

export function isBelowCalorieFloor(calories: number, sex: Sex): boolean {
  return calories < calorieFloor(sex);
}

function roundTo10(value: number): number {
  return Math.round(value / 10) * 10;
}

export function calculateCalorieTarget({
  tdee,
  goal,
  weeklyRateKg,
  sex,
}: {
  tdee: number;
  goal: HealthGoal;
  weeklyRateKg: number;
  sex: Sex;
}): { calorieTarget: number; clampedToFloor: boolean } {
  const raw = tdee + calculateGoalDelta(goal, weeklyRateKg);
  const floor = calorieFloor(sex);
  // Safety wins: if the floor is ever above TDEE + 1000 the floor still applies.
  const clamped = Math.max(floor, Math.min(raw, tdee + HEALTH_LIMITS.maxCalorieDelta));
  return { calorieTarget: roundTo10(clamped), clampedToFloor: raw < floor };
}

// Default split: protein 30 %, carbs 40 %, fat 30 % of calories; fiber
// 14 g / 1000 kcal; sugar limit 10 % of calories.
export function calculateMacroTargets(calorieTarget: number): Pick<
  HealthTargets,
  "proteinTargetG" | "carbTargetG" | "fatTargetG" | "fiberTargetG" | "sugarLimitG"
> {
  return {
    proteinTargetG: Math.round((calorieTarget * 0.3) / 4),
    carbTargetG: Math.round((calorieTarget * 0.4) / 4),
    fatTargetG: Math.round((calorieTarget * 0.3) / 9),
    fiberTargetG: Math.round((calorieTarget / 1000) * 14),
    sugarLimitG: Math.round((calorieTarget * 0.1) / 4),
  };
}

export function calculateWaterTarget(weightKg: number): number {
  const { mlPerKg, minMl, maxMl } = HEALTH_LIMITS.water;
  return Math.round(Math.min(maxMl, Math.max(minMl, weightKg * mlPerKg)));
}

export function calculateStepTarget(goal: HealthGoal): number {
  return goal === "lose" ? HEALTH_LIMITS.steps.lose : HEALTH_LIMITS.steps.default;
}

// The full set of targets for a profile. Throws HealthCalculationError when the
// DOB is invalid, the age is outside 13–120, or there is no weight at all.
export function calculateHealthTargets(input: TargetInput, today: string): TargetCalculation {
  if (!input.dateOfBirth) {
    throw new HealthCalculationError("invalid_dob", "Enter your date of birth.");
  }
  const ageYears = calculateAge(input.dateOfBirth, today);
  if (!isAgeInRange(ageYears)) {
    throw new HealthCalculationError(
      "age_out_of_range",
      `Age must be between ${HEALTH_LIMITS.ageYears.min} and ${HEALTH_LIMITS.ageYears.max}.`,
    );
  }
  const weightKg = input.currentWeightKg ?? input.targetWeightKg;
  if (weightKg === null || !(weightKg > 0)) {
    throw new HealthCalculationError("missing_weight", "Log your current weight first.");
  }

  const bmr = calculateBmr({ sex: input.sex, weightKg, heightCm: input.heightCm, ageYears });
  const tdee = calculateTdee(bmr, input.activityLevel);
  const goalDeltaKcal = calculateGoalDelta(input.goal, input.weeklyRateKg);
  const { calorieTarget, clampedToFloor } = calculateCalorieTarget({
    tdee,
    goal: input.goal,
    weeklyRateKg: input.weeklyRateKg,
    sex: input.sex,
  });

  return {
    calorieTarget,
    ...calculateMacroTargets(calorieTarget),
    waterTargetMl: calculateWaterTarget(weightKg),
    stepTarget: calculateStepTarget(input.goal),
    ageYears,
    weightKg,
    estimated: input.currentWeightKg === null,
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    goalDeltaKcal: Math.round(goalDeltaKcal),
    clampedToFloor,
    exceedsDisplayCap: calorieTarget > HEALTH_LIMITS.calorieDisplayCap,
  };
}

// TargetInput from a stored HealthProfile row (enum columns are plain text).
export function profileTargetInput(profile: {
  dateOfBirth: string | null;
  sex: string;
  heightCm: number;
  currentWeightKg: number | null;
  targetWeightKg: number | null;
  activityLevel: string;
  goal: string;
  weeklyRateKg: number;
}): TargetInput {
  return {
    dateOfBirth: profile.dateOfBirth,
    sex: profile.sex as Sex,
    heightCm: profile.heightCm,
    currentWeightKg: profile.currentWeightKg,
    targetWeightKg: profile.targetWeightKg,
    activityLevel: profile.activityLevel as ActivityLevel,
    goal: profile.goal as HealthGoal,
    weeklyRateKg: profile.weeklyRateKg,
  };
}

// calculateHealthTargets, or null when the profile can't be calculated yet.
export function tryCalculateHealthTargets(input: TargetInput, today: string): TargetCalculation | null {
  try {
    return calculateHealthTargets(input, today);
  } catch (error) {
    if (error instanceof HealthCalculationError) return null;
    throw error;
  }
}

export function pickTargets(source: HealthTargets): HealthTargets {
  return Object.fromEntries(HEALTH_TARGET_KEYS.map((key) => [key, source[key]])) as HealthTargets;
}

// A profile's stored targets; any may be null before the first calculation.
export function storedTargets(
  profile: { [K in HealthTargetKey]: number | null },
): Record<HealthTargetKey, number | null> {
  return Object.fromEntries(HEALTH_TARGET_KEYS.map((key) => [key, profile[key]])) as Record<
    HealthTargetKey,
    number | null
  >;
}

// Weight has moved far enough from the weight the targets were calculated
// from that recalculating is worth suggesting. Never true without a basis.
export function needsRecalculation(profile: {
  currentWeightKg: number | null;
  targetsWeightKg: number | null;
}): boolean {
  if (profile.currentWeightKg === null || profile.targetsWeightKg === null) return false;
  // Compare at 0.1 kg so float noise (79.99999) can't flip the hint.
  const diff = Math.round(Math.abs(profile.currentWeightKg - profile.targetsWeightKg) * 10) / 10;
  return diff >= HEALTH_LIMITS.recalcThresholdKg;
}

export type BmiCategory = "underweight" | "healthy" | "overweight" | "obese";

export const BMI_CATEGORY_LABELS: Record<BmiCategory, string> = {
  underweight: "Below the healthy range",
  healthy: "Healthy range",
  overweight: "Above the healthy range",
  obese: "Well above the healthy range",
};

// Informational only, never a target. One decimal.
export function calculateBmi(weightKg: number, heightCm: number): { value: number; category: BmiCategory } | null {
  if (!(weightKg > 0) || !(heightCm > 0)) return null;
  const meters = heightCm / 100;
  const value = Math.round((weightKg / (meters * meters)) * 10) / 10;
  const category: BmiCategory =
    value < 18.5 ? "underweight" : value < 25 ? "healthy" : value < 30 ? "overweight" : "obese";
  return { value, category };
}

// ---------------------------------------------------------------------------
// Food quantities (spec 4 HT-FOOD-06)
// ---------------------------------------------------------------------------

// The fields scaleNutrients needs from a food. Nutrients are per 100 base
// units; any the caller doesn't have (e.g. micros in a search result) are
// left out of the result.
export type ScalableFood = Partial<Nutrients> & {
  baseUnit: FoodBaseUnit;
  servingSizeG: number | null;
};

export type ScaleFailureReason = "unit_mismatch" | "no_serving_size" | "quantity_out_of_range";

export type ScaledNutrients =
  | ({ ok: true; quantityInBase: number } & Partial<Nutrients>)
  | { ok: false; reason: ScaleFailureReason; message: string };

// Nutrients for `quantity` of `unit` of a food, unrounded (round only for
// display). "piece" converts with servingSizeG; g/ml must match the food's
// base unit, since there is no density data to convert between them. The
// result in base units must be 0.1–5,000 g/ml (spec 10).
// Whether `unit` can be logged for a food: g only for a g food, ml only for
// an ml food (there's no density data to convert between them), and piece
// only when the food has a serving size. Null when it can.
export function entryUnitIssue(
  food: Pick<ScalableFood, "baseUnit" | "servingSizeG">,
  unit: FoodEntryUnit,
): { reason: "unit_mismatch" | "no_serving_size"; message: string } | null {
  if (unit === "piece") {
    if (!food.servingSizeG || food.servingSizeG <= 0) {
      return { reason: "no_serving_size", message: "This food has no piece size. Log it in grams or ml." };
    }
    return null;
  }
  if (unit !== food.baseUnit) {
    return {
      reason: "unit_mismatch",
      message:
        food.baseUnit === "ml"
          ? "This is a liquid measured in ml; it can't be logged in grams."
          : "This food is measured in grams; it can't be logged in ml.",
    };
  }
  return null;
}

export function scaleNutrients(food: ScalableFood, quantity: number, unit: FoodEntryUnit): ScaledNutrients {
  const { min, max } = HEALTH_LIMITS.food.quantity;
  if (!Number.isFinite(quantity) || quantity <= 0) {
    return { ok: false, reason: "quantity_out_of_range", message: "Enter a quantity above 0." };
  }

  const unitIssue = entryUnitIssue(food, unit);
  if (unitIssue) return { ok: false, ...unitIssue };
  const quantityInBase = unit === "piece" ? quantity * (food.servingSizeG as number) : quantity;

  if (quantityInBase < min || quantityInBase > max) {
    return {
      ok: false,
      reason: "quantity_out_of_range",
      message: `A single entry must be between ${min} and ${max.toLocaleString("en-US")} ${food.baseUnit}.`,
    };
  }

  const factor = quantityInBase / 100;
  const scaled: Partial<Nutrients> = {};
  for (const key of NUTRIENT_KEYS) {
    const value = food[key];
    if (typeof value === "number") scaled[key] = value * factor;
  }
  return { ok: true, quantityInBase, ...scaled };
}

// Display rounding: whole kcal, one decimal for grams and other nutrients.
export function roundNutrient(key: NutrientKey, value: number): number {
  return key === "calories" ? Math.round(value) : Math.round(value * 10) / 10;
}

// ---------------------------------------------------------------------------
// Activity burn (spec 7 HT-ACT-02)
// ---------------------------------------------------------------------------
//
//   kcal = MET × weightKg × durationHours
//
// An estimate: MET values are not adjusted for age or sex in v1, and the UI
// labels the result "Estimated burn".

// The only MET table. Rows are activity types, columns intensities.
export const MET_TABLE: Record<ActivityType, Record<Intensity, number>> = {
  walking: { low: 2.5, moderate: 3.5, high: 5.0 },
  jogging: { low: 6.0, moderate: 8.0, high: 10.0 },
  running: { low: 8.3, moderate: 11.0, high: 14.0 },
  cycling: { low: 4.0, moderate: 8.0, high: 12.0 },
  gym: { low: 3.5, moderate: 5.0, high: 7.0 },
  yoga: { low: 2.0, moderate: 3.0, high: 4.0 },
  swimming: { low: 5.0, moderate: 7.0, high: 10.0 },
  other: { low: 3.0, moderate: 5.0, high: 7.0 },
};

const BURN = HEALTH_LIMITS.activity;

// Whole kcal, clamped to 0–10,000. Null without a positive duration: no
// duration, no automatic burn.
export function estimateCaloriesBurned({
  type,
  intensity,
  durationMin,
  weightKg,
}: {
  type: ActivityType;
  intensity: Intensity;
  durationMin: number | null;
  weightKg: number;
}): number | null {
  if (durationMin === null || !(durationMin > 0) || !(weightKg > 0)) return null;
  const kcal = MET_TABLE[type][intensity] * weightKg * (durationMin / 60);
  return Math.min(BURN.caloriesBurned.max, Math.max(BURN.caloriesBurned.min, Math.round(kcal)));
}

// Minutes a steps-only walk took at 100 steps a minute (at least 1).
export function estimateDurationFromSteps(steps: number): number {
  return Math.min(BURN.durationMin.max, Math.max(BURN.durationMin.min, Math.round(steps / BURN.stepsPerMin)));
}

export type BurnWeight = {
  weightKg: number;
  // weigh-in: the latest BodyMetric; profile: HealthProfile.currentWeightKg;
  // default: 70 kg, shown as an estimate.
  source: "weigh-in" | "profile" | "default";
};

export function resolveBurnWeight(latestWeighInKg: number | null | undefined, profileWeightKg: number | null | undefined): BurnWeight {
  if (typeof latestWeighInKg === "number" && latestWeighInKg > 0) return { weightKg: latestWeighInKg, source: "weigh-in" };
  if (typeof profileWeightKg === "number" && profileWeightKg > 0) return { weightKg: profileWeightKg, source: "profile" };
  return { weightKg: BURN.fallbackWeightKg, source: "default" };
}

// The automatic burn for an entry. With a duration it is the type's MET at
// the chosen intensity. A steps-only entry gets one only when the user asks
// (`estimateFromSteps`): its steps become minutes at 100 a minute, at the
// moderate walking MET. Otherwise null.
export function autoCaloriesBurned(
  entry: {
    type: ActivityType;
    intensity: Intensity;
    steps: number | null;
    durationMin: number | null;
    estimateFromSteps?: boolean;
  },
  weightKg: number,
): number | null {
  if (entry.durationMin !== null) {
    return estimateCaloriesBurned({ type: entry.type, intensity: entry.intensity, durationMin: entry.durationMin, weightKg });
  }
  if (entry.estimateFromSteps && entry.steps !== null && entry.steps > 0) {
    return estimateCaloriesBurned({
      type: "walking",
      intensity: "moderate",
      durationMin: estimateDurationFromSteps(entry.steps),
      weightKg,
    });
  }
  return null;
}

// Whether a stored auto burn on a steps-only row came from "estimate from
// steps" (it can't have come from anything else), so recalculating it later
// keeps asking for one.
export function wasEstimatedFromSteps(row: {
  durationMin: number | null;
  caloriesBurned: number | null;
  caloriesBurnedManual: boolean;
}): boolean {
  return row.durationMin === null && row.caloriesBurned !== null && !row.caloriesBurnedManual;
}
