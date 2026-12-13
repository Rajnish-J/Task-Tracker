import { describe, expect, it } from "vitest";

import { HealthValidationError } from "@/lib/health/errors";
import { zeroNutrients } from "@/lib/health/nutrients";
import type { EntrySnapshot } from "@/lib/health/nutrition";
import {
  assertActivityConsistency,
  assertEntryQuantity,
  assertFoodVisible,
  assertNotFutureDate,
  assertNutrientSanity,
  assertProfileComplete,
  assertSafeCalorieTarget,
  assertUnitCompatible,
  assertWaterDailyCap,
  logDateIssue,
  REMOVED_FOOD_MESSAGE,
} from "@/lib/health/rules";

const TODAY = "2026-12-12";

// Runs `fn` and returns the HealthValidationError it threw.
function caught(fn: () => unknown): HealthValidationError {
  try {
    fn();
  } catch (error) {
    if (error instanceof HealthValidationError) return error;
    throw error;
  }
  throw new Error("expected a HealthValidationError");
}

const gramFood = { baseUnit: "g" as const, servingSizeG: 40 };
const liquid = { baseUnit: "ml" as const, servingSizeG: null };

describe("logDateIssue / assertNotFutureDate", () => {
  it("accepts today and the last 5 years", () => {
    expect(logDateIssue(TODAY, TODAY)).toBeNull();
    expect(logDateIssue("2021-12-12", TODAY)).toBeNull();
    expect(() => assertNotFutureDate("2026-01-01", TODAY)).not.toThrow();
  });

  it("rejects tomorrow, more than 5 years back and impossible days", () => {
    expect(logDateIssue("2026-12-13", TODAY)).toBe("The date can't be in the future.");
    expect(logDateIssue("2021-12-11", TODAY)).toBe("The date can't be more than 5 years ago.");
    expect(logDateIssue("2026-02-30", TODAY)).toBe("Choose a valid date.");
  });

  it("handles a leap-day 'today'", () => {
    expect(logDateIssue("2019-02-28", "2024-02-29")).toBeNull();
    expect(logDateIssue("2019-02-27", "2024-02-29")).not.toBeNull();
  });

  it("throws on the given field", () => {
    const error = caught(() => assertNotFutureDate("2027-01-01", TODAY, { field: "toDate" }));
    expect(error.code).toBe("invalid");
    expect(error.field).toBe("toDate");
  });
});

describe("assertFoodVisible", () => {
  it("allows global foods and the user's own", () => {
    expect(() => assertFoodVisible({ ownerUserId: null }, "u1")).not.toThrow();
    expect(() => assertFoodVisible({ ownerUserId: "u1" }, "u1")).not.toThrow();
  });

  it("reports another user's food exactly like a deleted one", () => {
    const foreign = caught(() => assertFoodVisible({ ownerUserId: "u2" }, "u1"));
    const missing = caught(() => assertFoodVisible(undefined, "u1"));
    expect(foreign.code).toBe("not_found");
    expect(foreign.message).toBe(REMOVED_FOOD_MESSAGE);
    expect(missing.message).toBe(foreign.message);
    expect(foreign.fieldErrors).toEqual({ entries: REMOVED_FOOD_MESSAGE });
  });
});

describe("assertUnitCompatible", () => {
  it("matches g to g foods and ml to ml foods", () => {
    expect(() => assertUnitCompatible(gramFood, "g")).not.toThrow();
    expect(() => assertUnitCompatible(liquid, "ml")).not.toThrow();
    expect(caught(() => assertUnitCompatible(gramFood, "ml")).message).toBe(
      "This food is measured in grams; it can't be logged in ml.",
    );
    expect(caught(() => assertUnitCompatible(liquid, "g")).message).toMatch(/liquid/);
  });

  it("needs a serving size for pieces", () => {
    expect(() => assertUnitCompatible(gramFood, "piece")).not.toThrow();
    expect(caught(() => assertUnitCompatible(liquid, "piece")).message).toMatch(/no piece size/);
  });

  it("prefixes the food's name", () => {
    expect(caught(() => assertUnitCompatible(gramFood, "ml", { label: "Roti" })).message).toMatch(/^Roti: /);
  });
});

describe("assertEntryQuantity", () => {
  it("returns the quantity in base units", () => {
    expect(assertEntryQuantity(150, "g", gramFood)).toBe(150);
    expect(assertEntryQuantity(2, "piece", gramFood)).toBe(80);
  });

  it("enforces 0.1–5,000 g after converting pieces", () => {
    expect(assertEntryQuantity(0.1, "g", gramFood)).toBe(0.1);
    expect(assertEntryQuantity(5000, "g", gramFood)).toBe(5000);
    expect(caught(() => assertEntryQuantity(0, "g", gramFood)).message).toBe("Enter a quantity above 0.");
    expect(caught(() => assertEntryQuantity(0.05, "g", gramFood)).message).toMatch(/at least 0.1 g/);
    expect(caught(() => assertEntryQuantity(5000.1, "g", gramFood)).message).toMatch(/at most 5,000 g/);
    // 126 pieces × 40 g is 5,040 g.
    expect(caught(() => assertEntryQuantity(126, "piece", gramFood)).message).toMatch(/at most 5,000 g/);
    expect(caught(() => assertEntryQuantity(Number.NaN, "g", gramFood)).code).toBe("invalid");
  });

  it("checks the unit first", () => {
    expect(caught(() => assertEntryQuantity(100, "ml", gramFood)).message).toMatch(/measured in grams/);
  });
});

describe("assertNutrientSanity", () => {
  const snapshot = (overrides: Partial<EntrySnapshot> = {}): EntrySnapshot => ({
    ...zeroNutrients(),
    quantityInBase: 100,
    calories: 350,
    carbsG: 70,
    proteinG: 10,
    ...overrides,
  });

  it("accepts a plausible entry", () => {
    expect(() => assertNutrientSanity(snapshot())).not.toThrow();
  });

  it("rejects negative or non-finite values", () => {
    expect(caught(() => assertNutrientSanity(snapshot({ fatG: -1 }))).message).toMatch(/invalid nutrition data/);
    expect(() => assertNutrientSanity(snapshot({ calories: Number.POSITIVE_INFINITY }))).toThrow();
  });

  it("rejects more than 20,000 kcal in one entry", () => {
    expect(() => assertNutrientSanity(snapshot({ calories: 20000 }))).not.toThrow();
    expect(caught(() => assertNutrientSanity(snapshot({ calories: 20001 }))).message).toBe("That quantity is too large.");
  });

  it("rejects a macro heavier than the food, within the 0.5 g epsilon", () => {
    expect(() => assertNutrientSanity(snapshot({ carbsG: 100.5 }))).not.toThrow();
    expect(caught(() => assertNutrientSanity(snapshot({ carbsG: 100.6 }))).message).toMatch(/more nutrients than its weight/);
  });
});

describe("assertWaterDailyCap", () => {
  it("allows up to 10,000 ml quietly and warns above it", () => {
    expect(assertWaterDailyCap(9500, 500)).toEqual({ totalMl: 10000, warning: false });
    expect(assertWaterDailyCap(9500, 501)).toEqual({ totalMl: 10001, warning: true });
  });

  it("rejects a day above 15,000 ml as a limit on amountMl", () => {
    expect(assertWaterDailyCap(14000, 1000)).toEqual({ totalMl: 15000, warning: true });
    const error = caught(() => assertWaterDailyCap(14000, 1001));
    expect(error.code).toBe("limit");
    expect(error.field).toBe("amountMl");
  });
});

describe("assertActivityConsistency", () => {
  const walk = { type: "walking" as const, steps: null, durationMin: 60, distanceKm: null };

  it("returns warnings for a fast but possible cadence", () => {
    expect(assertActivityConsistency({ ...walk, steps: 6000 })).toEqual([]);
    expect(assertActivityConsistency({ ...walk, steps: 15000 })).toHaveLength(1);
  });

  it("rejects an impossible cadence on steps", () => {
    const error = caught(() => assertActivityConsistency({ ...walk, steps: 18001 }));
    expect(error.fieldErrors).toHaveProperty("steps");
  });

  it("rejects implied speeds above 40 km/h on foot and 80 km/h cycling", () => {
    expect(() => assertActivityConsistency({ ...walk, type: "running", distanceKm: 40 })).not.toThrow();
    expect(caught(() => assertActivityConsistency({ ...walk, type: "running", distanceKm: 41 })).field).toBe("distanceKm");
    expect(() => assertActivityConsistency({ ...walk, type: "cycling", distanceKm: 80 })).not.toThrow();
    expect(() => assertActivityConsistency({ ...walk, type: "cycling", distanceKm: 81 })).toThrow(HealthValidationError);
    // No speed limit for swimming.
    expect(() => assertActivityConsistency({ ...walk, type: "swimming", distanceKm: 100 })).not.toThrow();
  });

  it("reports every failing field", () => {
    const error = caught(() => assertActivityConsistency({ type: "running", steps: 50000, durationMin: 10, distanceKm: 20 }));
    expect(Object.keys(error.fieldErrors).sort()).toEqual(["distanceKm", "steps"]);
  });
});

describe("assertSafeCalorieTarget", () => {
  it("keeps the floor per sex", () => {
    expect(() => assertSafeCalorieTarget("female", 1200)).not.toThrow();
    expect(caught(() => assertSafeCalorieTarget("female", 1199)).code).toBe("limit");
    expect(() => assertSafeCalorieTarget("male", 1500)).not.toThrow();
    expect(caught(() => assertSafeCalorieTarget("male", 1499)).message).toMatch(/1,500 kcal/);
    expect(() => assertSafeCalorieTarget("other", 1200)).not.toThrow();
  });

  it("allows a calculated target above the 6,000 kcal display cap, up to 10,000", () => {
    expect(() => assertSafeCalorieTarget("male", 6500)).not.toThrow();
    expect(() => assertSafeCalorieTarget("male", 10000)).not.toThrow();
    expect(caught(() => assertSafeCalorieTarget("male", 10001)).field).toBe("calorieTarget");
  });
});

describe("assertProfileComplete", () => {
  const complete = { dateOfBirth: "1990-01-01", heightCm: 170, currentWeightKg: 70 };

  it("passes a complete profile", () => {
    expect(() => assertProfileComplete(complete)).not.toThrow();
  });

  it("needs a profile", () => {
    expect(caught(() => assertProfileComplete(null)).code).toBe("not_found");
  });

  it("names every missing field", () => {
    const error = caught(() => assertProfileComplete({ ...complete, dateOfBirth: null, currentWeightKg: null }));
    expect(error.code).toBe("invalid");
    expect(Object.keys(error.fieldErrors).sort()).toEqual(["currentWeightKg", "dateOfBirth"]);
  });
});
