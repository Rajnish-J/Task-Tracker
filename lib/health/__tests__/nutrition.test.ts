import { describe, expect, it } from "vitest";

import { defaultMealType, microAgeBand } from "@/lib/health/constants";
import { pickNutrients, zeroNutrients } from "@/lib/health/nutrients";
import {
  computeEntrySnapshot,
  dailySeries,
  isDuplicateSubmission,
  mealSignature,
  microCoverage,
  microReferences,
  microReferencesForProfile,
  microStatus,
  nutrientTarget,
  pctOfCalories,
  rescaleSnapshot,
  summarizeNutrition,
  targetProgress,
  topContributors,
  trailingAverage,
  type CatalogFood,
  type NutritionEntryRow,
} from "@/lib/health/nutrition";

const roti: CatalogFood = {
  ...pickNutrients({
    calories: 297,
    proteinG: 9.8,
    carbsG: 46.4,
    sugarG: 2.1,
    fatG: 7.5,
    saturatedFatG: 3.7,
    fiberG: 9.7,
    sodiumMg: 2,
    ironMg: 2.9,
  }),
  baseUnit: "g",
  servingSizeG: 40,
};

const chai: CatalogFood = {
  ...pickNutrients({ calories: 52, proteinG: 1.4, carbsG: 6.3, sugarG: 6, fatG: 1.8, saturatedFatG: 1.1 }),
  baseUnit: "ml",
  servingSizeG: 150,
};

function ok<T extends { ok: boolean }>(result: T): Extract<T, { ok: true }> {
  if (!result.ok) throw new Error(`expected ok: ${JSON.stringify(result)}`);
  return result as Extract<T, { ok: true }>;
}

describe("computeEntrySnapshot", () => {
  it("scales every nutrient from the catalog: 2 rotis = 80 g", () => {
    const { snapshot } = ok(computeEntrySnapshot(roti, 2, "piece"));
    expect(snapshot.quantityInBase).toBe(80);
    expect(snapshot.calories).toBeCloseTo(237.6);
    expect(snapshot.ironMg).toBeCloseTo(2.32);
    // Nutrients the food doesn't list are stored as 0, never missing.
    expect(snapshot.vitaminB12Mcg).toBe(0);
  });

  it("halves when the quantity halves", () => {
    const two = ok(computeEntrySnapshot(roti, 2, "piece")).snapshot;
    const one = ok(computeEntrySnapshot(roti, 1, "piece")).snapshot;
    expect(one.calories).toBeCloseTo(two.calories / 2);
    expect(one.proteinG).toBeCloseTo(two.proteinG / 2);
    expect(one.fiberG).toBeCloseTo(two.fiberG / 2);
  });

  it("rejects a liquid logged in grams with a readable message", () => {
    const result = computeEntrySnapshot(chai, 200, "g");
    expect(result).toMatchObject({ ok: false, reason: "unit_mismatch" });
    expect(result.ok ? "" : result.message).toMatch(/measured in ml/);
  });

  it("rejects quantities above 5,000 g as too large", () => {
    expect(computeEntrySnapshot(roti, 5001, "g")).toMatchObject({ ok: false, message: "That quantity is too large." });
    expect(computeEntrySnapshot(roti, 126, "piece")).toMatchObject({ ok: false, message: "That quantity is too large." });
  });

  it("rejects implausible catalog data instead of storing it", () => {
    const broken = { ...roti, proteinG: 250 };
    expect(computeEntrySnapshot(broken, 100, "g")).toMatchObject({ ok: false, reason: "implausible" });
    const negative = { ...roti, sodiumMg: -5 };
    expect(computeEntrySnapshot(negative, 100, "g")).toMatchObject({ ok: false, reason: "implausible" });
    const dense = { ...roti, calories: 900 };
    expect(computeEntrySnapshot(dense, 5000, "g")).toMatchObject({ ok: false, reason: "implausible" });
  });

  it("clamps sugar to carbs and saturated + trans to fat, with a warning", () => {
    const slack = { ...roti, carbsG: 10, sugarG: 10.4, fatG: 5, saturatedFatG: 4, transFatG: 1.4 };
    const result = ok(computeEntrySnapshot(slack, 100, "g"));
    expect(result.snapshot.sugarG).toBe(result.snapshot.carbsG);
    expect(result.snapshot.saturatedFatG + result.snapshot.transFatG).toBeCloseTo(result.snapshot.fatG);
    expect(result.warnings).toHaveLength(2);
  });
});

describe("rescaleSnapshot", () => {
  it("scales a stored snapshot by the quantity ratio", () => {
    const { snapshot } = ok(computeEntrySnapshot(roti, 2, "piece"));
    const half = rescaleSnapshot(snapshot, 40);
    expect("ok" in half).toBe(false);
    if ("ok" in half) return;
    expect(half.calories).toBeCloseTo(snapshot.calories / 2);
    expect(half.quantityInBase).toBe(40);
  });

  it("refuses out-of-range quantities", () => {
    const { snapshot } = ok(computeEntrySnapshot(roti, 1, "piece"));
    expect(rescaleSnapshot(snapshot, 6000)).toMatchObject({ ok: false });
  });
});

describe("duplicate guard", () => {
  const rows = [
    { foodItemId: "roti", quantity: 2, unit: "piece" as const },
    { foodItemId: "dal", quantity: 150, unit: "g" as const },
  ];
  const created = new Date("2026-12-13T08:00:00Z");

  it("treats the same rows in any order as one meal", () => {
    expect(mealSignature(rows)).toBe(mealSignature([...rows].reverse()));
  });

  it("flags an identical meal within 10 seconds", () => {
    expect(isDuplicateSubmission({ createdAt: created, entries: rows }, rows, new Date("2026-12-13T08:00:09Z"))).toBe(true);
  });

  it("allows it after 10 seconds or with different rows", () => {
    expect(isDuplicateSubmission({ createdAt: created, entries: rows }, rows, new Date("2026-12-13T08:00:11Z"))).toBe(false);
    expect(
      isDuplicateSubmission({ createdAt: created, entries: rows }, [rows[0]], new Date("2026-12-13T08:00:01Z")),
    ).toBe(false);
    expect(
      isDuplicateSubmission(
        { createdAt: created, entries: rows },
        [{ ...rows[0], quantity: 3 }, rows[1]],
        new Date("2026-12-13T08:00:01Z"),
      ),
    ).toBe(false);
  });
});

describe("defaultMealType", () => {
  it.each([
    [0, "breakfast"],
    [10, "breakfast"],
    [11, "lunch"],
    [15, "lunch"],
    [16, "snack"],
    [18, "snack"],
    [19, "dinner"],
    [23, "dinner"],
  ] as const)("hour %i → %s", (hour, meal) => {
    expect(defaultMealType(hour)).toBe(meal);
  });
});

describe("targets and percentages", () => {
  it("uses 4/4/9 kcal per gram and shows null with no calories", () => {
    expect(pctOfCalories(50, 4, 400)).toBe(50);
    expect(pctOfCalories(20, 9, 360)).toBe(50);
    expect(pctOfCalories(10, 4, 0)).toBeNull();
  });

  it("prefers the profile's targets", () => {
    const targets = { calorieTarget: 2200, proteinTargetG: 150, sugarLimitG: 40 };
    expect(nutrientTarget("calories", targets)).toMatchObject({ value: 2200, source: "profile", kind: "target" });
    expect(nutrientTarget("protein", targets)).toMatchObject({ value: 150, source: "profile" });
    expect(nutrientTarget("sugar", targets)).toMatchObject({ value: 40, source: "profile", kind: "limit" });
  });

  it("falls back to the default split of the calorie target, or 2,000 kcal", () => {
    expect(nutrientTarget("calories", {})).toBeNull();
    expect(nutrientTarget("fiber", { calorieTarget: 2000 })).toMatchObject({ value: 28, source: "default" });
    expect(nutrientTarget("sugar", {})).toMatchObject({ value: 50, kind: "limit", source: "default" });
    const carbs = nutrientTarget("carbs", { calorieTarget: 2000 });
    expect(carbs?.band).toEqual([225, 325]);
    expect(carbs?.value).toBe(275);
  });

  it("never reports negative remaining, and only flags 'over' where it matters", () => {
    expect(targetProgress(40, 30, false)).toMatchObject({ remaining: 0, over: 10, exceeded: false });
    expect(targetProgress(60, 50, true)).toMatchObject({ remaining: 0, exceeded: true });
    expect(targetProgress(20, 50, true)).toMatchObject({ remaining: 30, exceeded: false });
  });
});

describe("micronutrients", () => {
  it("has the DRI values for 25–30-year-old men and women", () => {
    const male = Object.fromEntries(microReferences("male", 27).map((ref) => [ref.key, ref.rda]));
    const female = Object.fromEntries(microReferences("female", 27).map((ref) => [ref.key, ref.rda]));
    expect(male).toEqual({
      sodiumMg: 1500,
      potassiumMg: 3400,
      calciumMg: 1000,
      ironMg: 8,
      magnesiumMg: 400,
      zincMg: 11,
      vitaminAMcg: 900,
      vitaminCMg: 90,
      vitaminDMcg: 15,
      vitaminB12Mcg: 2.4,
      folateMcg: 400,
    });
    expect(female).toMatchObject({ ironMg: 18, magnesiumMg: 310, zincMg: 8, vitaminAMcg: 700, vitaminCMg: 75, potassiumMg: 2600 });
  });

  it("uses the higher RDA for 'other' and the 19–30 band by default", () => {
    const other = microReferences("other", null);
    expect(other.find((ref) => ref.key === "ironMg")?.rda).toBe(18);
    expect(other.find((ref) => ref.key === "zincMg")?.rda).toBe(11);
    expect(microAgeBand(null)).toBe("19-30");
    expect(microAgeBand(45)).toBe("31-50");
    expect(microAgeBand(13)).toBe("14-18");
    expect(microReferencesForProfile(null, "2026-12-13").find((ref) => ref.key === "ironMg")?.rda).toBe(8);
  });

  it("marks sodium over its 2,300 mg limit as high", () => {
    const sodium = microReferences("male", 27).find((ref) => ref.key === "sodiumMg")!;
    expect(microStatus(2400, sodium)).toBe("high");
    expect(microStatus(2000, sodium)).toBe("on_track");
    expect(microStatus(800, sodium)).toBe("low");
  });

  it("compares daily averages and reports missing data as 0 / Low", () => {
    const refs = microReferences("male", 27);
    const coverage = microCoverage({ calciumMg: 7000, ironMg: 70 }, 7, refs);
    const calcium = coverage.rows.find((row) => row.key === "calciumMg")!;
    expect(calcium.dailyAverage).toBe(1000);
    expect(calcium.status).toBe("on_track");
    const b12 = coverage.rows.find((row) => row.key === "vitaminB12Mcg")!;
    expect(b12).toMatchObject({ total: 0, dailyAverage: 0, status: "low" });
    expect(coverage).toMatchObject({ met: 2, total: 11, pct: 18 });
  });
});

function entry(partial: Partial<NutritionEntryRow> & { id: string }): NutritionEntryRow {
  return {
    ...zeroNutrients(),
    mealLogId: "m1",
    logDate: "2026-12-13",
    mealType: "breakfast",
    mealNotes: null,
    mealCreatedAt: "2026-12-13T08:00:00.000Z",
    foodItemId: "f1",
    foodName: "Roti",
    brand: null,
    quantity: 1,
    unit: "piece",
    quantityInBase: 40,
    createdAt: "2026-12-13T08:00:00.000Z",
    ...partial,
  };
}

describe("summarizeNutrition", () => {
  const rows = [
    entry({ id: "a", calories: 120, proteinG: 4 }),
    entry({ id: "b", calories: 200, foodName: "Dal", createdAt: "2026-12-13T08:01:00.000Z" }),
    entry({ id: "c", calories: 500, mealLogId: "m2", mealType: "dinner", mealCreatedAt: "2026-12-13T20:00:00.000Z" }),
    entry({ id: "d", calories: 300, mealLogId: "m3", mealType: "lunch", logDate: "2026-12-11" }),
    entry({ id: "out", calories: 999, mealLogId: "m4", logDate: "2026-12-01" }),
  ];

  it("totals equal the sum of the daily buckets and ignore rows outside the range", () => {
    const summary = summarizeNutrition(rows, "2026-12-11", "2026-12-13");
    expect(summary.totals.calories).toBe(1120);
    expect(summary.series.map((day) => day.calories)).toEqual([300, 0, 820]);
    expect(summary.series.reduce((sum, day) => sum + day.calories, 0)).toBe(summary.totals.calories);
    expect(summary.mealTotals.breakfast.calories).toBe(320);
    expect(summary.daysLogged).toBe(2);
  });

  it("groups newest date first, meals in day order, entries by time", () => {
    const summary = summarizeNutrition(rows, "2026-12-11", "2026-12-13");
    expect(summary.days.map((day) => day.date)).toEqual(["2026-12-13", "2026-12-11"]);
    expect(summary.days[0].meals.map((meal) => meal.mealType)).toEqual(["breakfast", "dinner"]);
    expect(summary.days[0].meals[0].entries.map((row) => row.id)).toEqual(["a", "b"]);
    expect(summary.days[0].meals[0].totals.calories).toBe(320);
  });

  it("works with no data", () => {
    const summary = summarizeNutrition([], "2026-12-13", "2026-12-13");
    expect(summary).toMatchObject({ days: [], daysLogged: 0 });
    expect(summary.series).toHaveLength(1);
    expect(summary.totals.calories).toBe(0);
  });

  it("ranks top contributors by summed nutrient per food", () => {
    const top = topContributors(rows.slice(0, 4), "calories", 2);
    expect(top.map((item) => [item.foodName, item.value, item.entries])).toEqual([
      ["Roti", 920, 3],
      ["Dal", 200, 1],
    ]);
    expect(top[0].share).toBeCloseTo(920 / 1120);
  });

  it("builds zero-filled daily series and a trailing average", () => {
    const series = dailySeries(rows, "calories", "2026-12-11", "2026-12-13");
    expect(series.map((day) => day.value)).toEqual([300, 0, 820]);
    const average = trailingAverage(series, 2);
    expect(average.map((day) => day.value)).toEqual([300, 150, 410]);
  });
});
