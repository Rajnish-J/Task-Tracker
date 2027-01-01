import { describe, expect, it } from "vitest";

import { computeEntrySnapshot, isDuplicateSubmission } from "@/lib/health/nutrition";
import { pickNutrients } from "@/lib/health/nutrients";
import { buildQuickFood, entryFoodKey, quickFoodResult, type QuickFoodInput } from "@/lib/health/quick-food";
import { foodEntrySchema, mealLogSchema } from "@/lib/health/validation";

const input = (patch: Partial<QuickFoodInput>): QuickFoodInput => ({
  name: "Masala peanuts",
  basis: "per100",
  baseUnit: "g",
  servingSize: "",
  calories: "580",
  ...patch,
});

function food(patch: Partial<QuickFoodInput> = {}) {
  const result = buildQuickFood(input(patch));
  if (!result.ok) throw new Error(JSON.stringify(result.fieldErrors));
  return result.food;
}

function errors(patch: Partial<QuickFoodInput>) {
  const result = buildQuickFood(input(patch));
  return result.ok ? {} : result.fieldErrors;
}

const oneServing = (values: ReturnType<typeof food>) => {
  const result = computeEntrySnapshot(
    { ...pickNutrients(values), baseUnit: values.baseUnit, servingSizeG: values.servingSizeG },
    1,
    "piece",
  );
  if (!result.ok) throw new Error(result.message);
  return result.snapshot;
};

describe("buildQuickFood", () => {
  it("keeps per-100 values as typed", () => {
    expect(food({ proteinG: "24" })).toMatchObject({ calories: 580, proteinG: 24, servingSizeG: null, servings: null });
  });

  it("remembers which nutrients were given", () => {
    expect(food({ proteinG: "24", fatG: " " }).providedNutrients).toEqual(["calories", "proteinG"]);
  });

  it("converts a weighed serving to per 100", () => {
    const values = food({ basis: "serving", servingSize: "30", calories: "174", proteinG: "7.2" });
    expect(values).toMatchObject({ calories: 580, proteinG: 24, servingSizeG: 30 });
    expect(oneServing(values).calories).toBeCloseTo(174, 2);
  });

  it("assumes 100 for a serving with no weight", () => {
    expect(food({ basis: "serving", calories: "262" })).toMatchObject({ calories: 262, servingSizeG: 100 });
  });

  it.each([
    ["1400", "60", "150", "60"],
    ["1800", "", "", "200"],
    ["999", "1", "1", "1"],
  ])("assumes enough weight for a big serving (%s kcal) and logs what was typed", (calories, proteinG, carbsG, fatG) => {
    const values = food({ basis: "serving", calories, proteinG, carbsG, fatG });
    expect(values.calories).toBeLessThanOrEqual(900);
    const logged = oneServing(values);
    expect(logged.calories).toBeCloseTo(Number(calories), 1);
    expect(logged.fatG).toBeCloseTo(Number(fatG), 1);
  });

  it("reports bad input on its field", () => {
    expect(errors({ calories: "" })).toHaveProperty("calories");
    expect(errors({ calories: "-1" })).toHaveProperty("calories");
    expect(errors({ calories: "901" })).toHaveProperty("calories");
    expect(errors({ name: "  " })).toHaveProperty("name");
    expect(errors({ servingSize: "0" })).toHaveProperty("servingSize");
    expect(errors({ sugarG: "9", carbsG: "5" })).toHaveProperty("sugarG");
  });

  it("blames the weight when a serving is too light for its calories", () => {
    expect(errors({ basis: "serving", servingSize: "10", calories: "262" }).calories).toMatch(/serving weight/);
  });
});

describe("quick foods in a meal", () => {
  const row = { rowId: "r1", quantity: 1, unit: "piece" };

  it("accepts a quick food after the trip through JSON", () => {
    const meal = mealLogSchema("2027-01-01").parse({
      logDate: "2027-01-01",
      mealType: "snack",
      entries: JSON.stringify([{ ...row, quickFood: food({ servingSize: "30" }) }]),
    });
    expect(meal.entries[0].quickFood).toEqual(food({ servingSize: "30" }));
  });

  it("rejects one combined with a catalog food or an existing entry", () => {
    expect(foodEntrySchema.safeParse({ ...row, quickFood: food(), foodItemId: "roti" }).success).toBe(false);
    expect(foodEntrySchema.safeParse({ ...row, quickFood: food(), entryId: "e1" }).success).toBe(false);
  });

  it("rejects implausible values the browser didn't catch", () => {
    expect(foodEntrySchema.safeParse({ ...row, quickFood: { ...food(), calories: 5000 } }).success).toBe(false);
  });

  it("doesn't mistake two different quick foods for a double submit", () => {
    const entry = (foodName: string) => [{ foodItemId: entryFoodKey({ foodName }), quantity: 1, unit: "piece" as const }];
    const now = new Date();
    expect(isDuplicateSubmission({ createdAt: now, entries: entry("Samosa") }, entry("Vada"), now)).toBe(false);
    expect(isDuplicateSubmission({ createdAt: now, entries: entry("Samosa") }, entry("samosa "), now)).toBe(true);
    expect(entryFoodKey({ foodItemId: "roti", foodName: "Roti" })).toBe("roti");
  });

  it("gives the composer a stand-in that can't clash with a catalog id", () => {
    expect(quickFoodResult(food(), "k1")).toMatchObject({ id: "quick:k1", name: "Masala peanuts", calories: 580, isCustom: false });
  });
});
