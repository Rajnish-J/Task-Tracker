import { describe, expect, it } from "vitest";

import {
  calculateAge,
  calculateBmi,
  calculateBmr,
  calculateCalorieTarget,
  calculateGoalDelta,
  calculateHealthTargets,
  calculateMacroTargets,
  calculateStepTarget,
  calculateTdee,
  calculateWaterTarget,
  HEALTH_TARGET_KEYS,
  HealthCalculationError,
  isBelowCalorieFloor,
  needsRecalculation,
  roundNutrient,
  scaleNutrients,
  tryCalculateHealthTargets,
  type TargetInput,
} from "@/lib/health/calculations";

const TODAY = "2026-12-12";

// 28-year-old man, 175 cm, 78 kg, moderately active.
const MALE: TargetInput = {
  dateOfBirth: "1998-06-01",
  sex: "male",
  heightCm: 175,
  currentWeightKg: 78,
  targetWeightKg: 72,
  activityLevel: "moderate",
  goal: "maintain",
  weeklyRateKg: 0.5,
};

function expectCode(fn: () => unknown, code: string) {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(HealthCalculationError);
    expect((error as HealthCalculationError).code).toBe(code);
    return;
  }
  throw new Error("expected a HealthCalculationError");
}

describe("calculateAge", () => {
  it("counts whole calendar years", () => {
    expect(calculateAge("1998-06-01", TODAY)).toBe(28);
  });

  it("turns a year older exactly on the birthday", () => {
    expect(calculateAge("2000-12-12", "2026-12-12")).toBe(26);
    expect(calculateAge("2000-12-13", "2026-12-12")).toBe(25);
  });

  it("treats a Feb 29 birthday as Mar 1 in non-leap years", () => {
    expect(calculateAge("2004-02-29", "2027-02-28")).toBe(22);
    expect(calculateAge("2004-02-29", "2027-03-01")).toBe(23);
    expect(calculateAge("2004-02-29", "2028-02-29")).toBe(24);
  });

  it("rejects invalid and future dates", () => {
    expectCode(() => calculateAge("1998-02-30", TODAY), "invalid_dob");
    expectCode(() => calculateAge("not-a-date", TODAY), "invalid_dob");
    expectCode(() => calculateAge("2027-01-01", TODAY), "invalid_dob");
  });
});

describe("BMR and TDEE", () => {
  it("matches Mifflin-St Jeor for the reference man", () => {
    const bmr = calculateBmr({ sex: "male", weightKg: 78, heightCm: 175, ageYears: 28 });
    expect(bmr).toBeCloseTo(1738.75);
    expect(calculateTdee(bmr, "moderate")).toBeCloseTo(2695.06, 1);
  });

  it("uses −161 for women and the average for other", () => {
    expect(calculateBmr({ sex: "female", weightKg: 78, heightCm: 175, ageYears: 28 })).toBeCloseTo(1572.75);
    expect(calculateBmr({ sex: "other", weightKg: 78, heightCm: 175, ageYears: 28 })).toBeCloseTo(1655.75);
  });

  it("applies every activity factor", () => {
    expect(calculateTdee(1000, "sedentary")).toBeCloseTo(1200);
    expect(calculateTdee(1000, "light")).toBeCloseTo(1375);
    expect(calculateTdee(1000, "moderate")).toBeCloseTo(1550);
    expect(calculateTdee(1000, "active")).toBeCloseTo(1725);
    expect(calculateTdee(1000, "very_active")).toBeCloseTo(1900);
  });
});

describe("goal delta and calorie target", () => {
  it("is 0 for maintain regardless of rate", () => {
    expect(calculateGoalDelta("maintain", 1)).toBe(0);
  });

  it("converts weekly rate at 7700 kcal/kg", () => {
    expect(calculateGoalDelta("lose", 0.5)).toBeCloseTo(-550);
    expect(calculateGoalDelta("gain", 0.25)).toBeCloseTo(275);
  });

  it("caps the delta at ±1000 kcal/day", () => {
    expect(calculateGoalDelta("lose", 1)).toBe(-1000);
    expect(calculateGoalDelta("gain", 1)).toBe(1000);
  });

  it("raises an unsafe target to the floor and flags it", () => {
    expect(calculateCalorieTarget({ tdee: 1600, goal: "lose", weeklyRateKg: 1, sex: "male" })).toEqual({
      calorieTarget: 1500,
      clampedToFloor: true,
    });
    expect(calculateCalorieTarget({ tdee: 1500, goal: "lose", weeklyRateKg: 0.5, sex: "female" })).toEqual({
      calorieTarget: 1200,
      clampedToFloor: true,
    });
    expect(calculateCalorieTarget({ tdee: 1500, goal: "lose", weeklyRateKg: 0.5, sex: "other" }).calorieTarget).toBe(
      1200,
    );
  });

  it("rounds calories to the nearest 10", () => {
    expect(calculateCalorieTarget({ tdee: 2695.06, goal: "maintain", weeklyRateKg: 0, sex: "male" }).calorieTarget).toBe(
      2700,
    );
  });

  it("knows the floors", () => {
    expect(isBelowCalorieFloor(1499, "male")).toBe(true);
    expect(isBelowCalorieFloor(1500, "male")).toBe(false);
    expect(isBelowCalorieFloor(1200, "female")).toBe(false);
  });
});

describe("default targets", () => {
  it("splits macros 30/40/30 with fiber and sugar", () => {
    expect(calculateMacroTargets(2000)).toEqual({
      proteinTargetG: 150,
      carbTargetG: 200,
      fatTargetG: 67,
      fiberTargetG: 28,
      sugarLimitG: 50,
    });
  });

  it("clamps water to 1500–5000 ml", () => {
    expect(calculateWaterTarget(78)).toBe(2730);
    expect(calculateWaterTarget(30)).toBe(1500);
    expect(calculateWaterTarget(200)).toBe(5000);
  });

  it("asks for 10,000 steps when losing", () => {
    expect(calculateStepTarget("lose")).toBe(10000);
    expect(calculateStepTarget("maintain")).toBe(8000);
    expect(calculateStepTarget("gain")).toBe(8000);
  });
});

describe("calculateHealthTargets", () => {
  it("computes the reference man at maintenance", () => {
    const result = calculateHealthTargets(MALE, TODAY);
    expect(result).toMatchObject({
      ageYears: 28,
      bmr: 1739,
      tdee: 2695,
      calorieTarget: 2700,
      proteinTargetG: 203,
      carbTargetG: 270,
      fatTargetG: 90,
      fiberTargetG: 38,
      sugarLimitG: 68,
      waterTargetMl: 2730,
      stepTarget: 8000,
      estimated: false,
      clampedToFloor: false,
      exceedsDisplayCap: false,
    });
  });

  it("computes the reference man losing 0.5 kg/week", () => {
    const result = calculateHealthTargets({ ...MALE, goal: "lose" }, TODAY);
    expect(result.goalDeltaKcal).toBe(-550);
    expect(result.calorieTarget).toBe(2150);
    expect(result.stepTarget).toBe(10000);
  });

  it("computes the female equivalent", () => {
    const result = calculateHealthTargets({ ...MALE, sex: "female" }, TODAY);
    expect(result.bmr).toBe(1573);
    expect(result.tdee).toBe(2438);
    expect(result.calorieTarget).toBe(2440);
  });

  it("clamps a small, sedentary woman losing fast to the floor", () => {
    const result = calculateHealthTargets(
      {
        ...MALE,
        sex: "female",
        heightCm: 150,
        currentWeightKg: 45,
        activityLevel: "sedentary",
        goal: "lose",
        weeklyRateKg: 1,
        dateOfBirth: "1970-01-01",
      },
      TODAY,
    );
    expect(result.calorieTarget).toBe(1200);
    expect(result.clampedToFloor).toBe(true);
  });

  it("returns positive integers for every target", () => {
    const result = calculateHealthTargets({ ...MALE, goal: "gain", weeklyRateKg: 0.75 }, TODAY);
    for (const key of HEALTH_TARGET_KEYS) {
      expect(Number.isInteger(result[key])).toBe(true);
      expect(result[key]).toBeGreaterThan(0);
    }
  });

  it("estimates from target weight when current weight is missing", () => {
    const result = calculateHealthTargets({ ...MALE, currentWeightKg: null }, TODAY);
    expect(result.estimated).toBe(true);
    expect(result.weightKg).toBe(72);
  });

  it("fails without any weight", () => {
    expectCode(() => calculateHealthTargets({ ...MALE, currentWeightKg: null, targetWeightKg: null }, TODAY), "missing_weight");
    expect(tryCalculateHealthTargets({ ...MALE, currentWeightKg: null, targetWeightKg: null }, TODAY)).toBeNull();
  });

  it("enforces the 13–120 age window", () => {
    expect(calculateHealthTargets({ ...MALE, dateOfBirth: "2013-12-12" }, TODAY).ageYears).toBe(13);
    expectCode(() => calculateHealthTargets({ ...MALE, dateOfBirth: "2013-12-13" }, TODAY), "age_out_of_range");
    expect(calculateHealthTargets({ ...MALE, dateOfBirth: "1906-12-13" }, TODAY).ageYears).toBe(119);
    expectCode(() => calculateHealthTargets({ ...MALE, dateOfBirth: "1905-12-12" }, TODAY), "age_out_of_range");
    expectCode(() => calculateHealthTargets({ ...MALE, dateOfBirth: TODAY }, TODAY), "age_out_of_range");
    expectCode(() => calculateHealthTargets({ ...MALE, dateOfBirth: null }, TODAY), "invalid_dob");
  });

  it("flags targets above the 6,000 kcal display cap", () => {
    const result = calculateHealthTargets(
      { ...MALE, heightCm: 210, currentWeightKg: 300, activityLevel: "very_active", goal: "gain", weeklyRateKg: 1 },
      TODAY,
    );
    expect(result.calorieTarget).toBeGreaterThan(6000);
    expect(result.exceedsDisplayCap).toBe(true);
  });

  it("never moves the target more than 1000 kcal from TDEE", () => {
    const result = calculateHealthTargets({ ...MALE, goal: "gain", weeklyRateKg: 1 }, TODAY);
    expect(result.calorieTarget - result.tdee).toBeLessThanOrEqual(1005);
  });
});

describe("needsRecalculation", () => {
  it("fires at a 2 kg change in either direction", () => {
    expect(needsRecalculation({ currentWeightKg: 76, targetsWeightKg: 78 })).toBe(true);
    expect(needsRecalculation({ currentWeightKg: 80, targetsWeightKg: 78 })).toBe(true);
    expect(needsRecalculation({ currentWeightKg: 76.1, targetsWeightKg: 78 })).toBe(false);
  });

  it("ignores float noise and missing values", () => {
    expect(needsRecalculation({ currentWeightKg: 79.99999, targetsWeightKg: 78 })).toBe(true);
    expect(needsRecalculation({ currentWeightKg: null, targetsWeightKg: 78 })).toBe(false);
    expect(needsRecalculation({ currentWeightKg: 70, targetsWeightKg: null })).toBe(false);
  });
});

describe("calculateBmi", () => {
  it("is informational with one decimal", () => {
    expect(calculateBmi(78, 175)).toEqual({ value: 25.5, category: "overweight" });
    expect(calculateBmi(65, 175)).toEqual({ value: 21.2, category: "healthy" });
    expect(calculateBmi(0, 175)).toBeNull();
  });
});

describe("scaleNutrients", () => {
  const roti = { baseUnit: "g" as const, servingSizeG: 40, calories: 297, proteinG: 9.8, carbsG: 46.4, fatG: 7.5 };
  const milk = { baseUnit: "ml" as const, servingSizeG: 200, calories: 58, proteinG: 3.1 };

  it("converts pieces with the serving size", () => {
    const result = scaleNutrients(roti, 2, "piece");
    expect(result).toMatchObject({ ok: true, quantityInBase: 80 });
    if (!result.ok) throw new Error("expected ok");
    expect(result.calories).toBeCloseTo(237.6);
    expect(roundNutrient("calories", result.calories!)).toBe(238);
    expect(roundNutrient("proteinG", result.proteinG!)).toBe(7.8);
  });

  it("scales grams and ml in the food's base unit", () => {
    expect(scaleNutrients(roti, 150, "g")).toMatchObject({ ok: true, quantityInBase: 150, calories: 445.5 });
    expect(scaleNutrients(milk, 250, "ml")).toMatchObject({ ok: true, quantityInBase: 250, calories: 145 });
  });

  it("only returns the nutrients the food has", () => {
    const result = scaleNutrients(milk, 100, "ml");
    expect(result).not.toHaveProperty("fatG");
  });

  it("blocks a unit that doesn't match the base unit", () => {
    expect(scaleNutrients(milk, 100, "g")).toMatchObject({ ok: false, reason: "unit_mismatch" });
    expect(scaleNutrients(roti, 100, "ml")).toMatchObject({ ok: false, reason: "unit_mismatch" });
  });

  it("needs a serving size for pieces", () => {
    expect(scaleNutrients({ ...roti, servingSizeG: null }, 1, "piece")).toMatchObject({ ok: false, reason: "no_serving_size" });
  });

  it("rejects quantities ≤ 0 and above 5,000 g/ml", () => {
    expect(scaleNutrients(roti, 0, "g")).toMatchObject({ ok: false, reason: "quantity_out_of_range" });
    expect(scaleNutrients(roti, -1, "g")).toMatchObject({ ok: false, reason: "quantity_out_of_range" });
    expect(scaleNutrients(roti, Number.NaN, "g")).toMatchObject({ ok: false, reason: "quantity_out_of_range" });
    expect(scaleNutrients(roti, 5001, "g")).toMatchObject({ ok: false, reason: "quantity_out_of_range" });
    expect(scaleNutrients(roti, 126, "piece")).toMatchObject({ ok: false, reason: "quantity_out_of_range" });
    expect(scaleNutrients(roti, 5000, "g")).toMatchObject({ ok: true });
  });
});
