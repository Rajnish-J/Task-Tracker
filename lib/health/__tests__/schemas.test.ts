import { describe, expect, it } from "vitest";

import {
  aboutYouSchema,
  addWaterSchema,
  bodyMetricSchema,
  customWaterAmountSchema,
  foodEntrySchema,
  foodEntryUpdateSchema,
  goalWeightIssue,
  mealLogSchema,
  onboardingSchema,
  profileSettingsSchema,
  repeatMealsSchema,
  targetsSchemaFor,
  toFieldErrors,
  updateWaterSchema,
} from "@/lib/health/schemas";

const TODAY = "2026-12-12";

const VALID_ONBOARDING = {
  dateOfBirth: "1998-06-01",
  sex: "male",
  heightCm: "175",
  currentWeightKg: "78",
  goal: "lose",
  targetWeightKg: "72",
  weeklyRateKg: "0.5",
  activityLevel: "moderate",
  calorieTarget: "2150",
  proteinTargetG: "161",
  carbTargetG: "215",
  fatTargetG: "72",
  fiberTargetG: "30",
  sugarLimitG: "54",
  waterTargetMl: "2730",
  stepTarget: "10000",
};

function errorsOf(result: { success: boolean; error?: unknown }) {
  expect(result.success).toBe(false);
  return toFieldErrors(result.error as never);
}

describe("onboardingSchema", () => {
  it("parses FormData strings into numbers", () => {
    const result = onboardingSchema(TODAY).parse(VALID_ONBOARDING);
    expect(result.heightCm).toBe(175);
    expect(result.weeklyRateKg).toBe(0.5);
    expect(result.targetWeightKg).toBe(72);
  });

  it("rejects ages outside 13–120", () => {
    expect(errorsOf(aboutYouSchema(TODAY).safeParse({ ...VALID_ONBOARDING, dateOfBirth: "2014-01-01" }))).toHaveProperty(
      "dateOfBirth",
    );
    expect(errorsOf(aboutYouSchema(TODAY).safeParse({ ...VALID_ONBOARDING, dateOfBirth: "1900-01-01" }))).toHaveProperty(
      "dateOfBirth",
    );
    expect(errorsOf(aboutYouSchema(TODAY).safeParse({ ...VALID_ONBOARDING, dateOfBirth: "" }))).toHaveProperty(
      "dateOfBirth",
    );
  });

  it("bounds height and weight", () => {
    const errors = errorsOf(
      aboutYouSchema(TODAY).safeParse({ ...VALID_ONBOARDING, heightCm: "99", currentWeightKg: "401" }),
    );
    expect(errors.heightCm).toMatch(/100 and 250/);
    expect(errors.currentWeightKg).toMatch(/20 and 400/);
  });

  it("rejects text, zero and extra decimals for weight", () => {
    for (const value of ["abc", "0", "78.25", ""]) {
      expect(errorsOf(aboutYouSchema(TODAY).safeParse({ ...VALID_ONBOARDING, currentWeightKg: value }))).toHaveProperty(
        "currentWeightKg",
      );
    }
  });

  it("requires a target on the right side for lose/gain", () => {
    expect(errorsOf(onboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, targetWeightKg: "80" }))).toHaveProperty(
      "targetWeightKg",
    );
    expect(errorsOf(onboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, targetWeightKg: "" }))).toHaveProperty(
      "targetWeightKg",
    );
    expect(
      onboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, goal: "maintain", targetWeightKg: "" }).success,
    ).toBe(true);
  });

  it("bounds the target weight to 30–300 kg", () => {
    expect(
      errorsOf(onboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, goal: "maintain", targetWeightKg: "301" })),
    ).toHaveProperty("targetWeightKg");
  });

  it("only offers the four weekly rates", () => {
    expect(errorsOf(onboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, weeklyRateKg: "2" }))).toHaveProperty(
      "weeklyRateKg",
    );
  });

  it("enforces the calorie floor", () => {
    expect(errorsOf(onboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, calorieTarget: "1400" }))).toHaveProperty(
      "calorieTarget",
    );
  });
});

describe("goalWeightIssue", () => {
  it("allows maintain without a target", () => {
    expect(goalWeightIssue("maintain", 78, null)).toBeNull();
    expect(goalWeightIssue("gain", 78, 82)).toBeNull();
    expect(goalWeightIssue("gain", 78, 70)).toMatch(/above/);
  });
});

describe("targetsSchemaFor", () => {
  it("needs positive whole numbers", () => {
    const errors = errorsOf(
      targetsSchemaFor("female").safeParse({
        ...VALID_ONBOARDING,
        calorieTarget: "1200",
        proteinTargetG: "0",
        stepTarget: "8000.5",
      }),
    );
    expect(errors).not.toHaveProperty("calorieTarget");
    expect(errors).toHaveProperty("proteinTargetG");
    expect(errors).toHaveProperty("stepTarget");
  });
});

describe("bodyMetricSchema", () => {
  const base = { logDate: TODAY, weightKg: "77.6", bodyFatPct: "", waistCm: "", chestCm: "", hipCm: "", notes: "" };

  it("turns blank optional fields into null", () => {
    expect(bodyMetricSchema(TODAY).parse(base)).toEqual({
      logDate: TODAY,
      weightKg: 77.6,
      bodyFatPct: null,
      waistCm: null,
      chestCm: null,
      hipCm: null,
      notes: null,
    });
  });

  it("rejects future dates and out-of-range measurements", () => {
    const errors = errorsOf(
      bodyMetricSchema(TODAY).safeParse({ ...base, logDate: "2026-12-13", bodyFatPct: "71", waistCm: "29" }),
    );
    expect(errors).toHaveProperty("logDate");
    expect(errors).toHaveProperty("bodyFatPct");
    expect(errors).toHaveProperty("waistCm");
  });
});

describe("profileSettingsSchema", () => {
  it("rejects a DOB implying an age outside 13–120", () => {
    expect(
      errorsOf(profileSettingsSchema(TODAY).safeParse({ dateOfBirth: "2020-01-01", sex: "male", heightCm: "175" })),
    ).toHaveProperty("dateOfBirth");
  });
});

describe("mealLogSchema", () => {
  const row = (extra: Record<string, unknown> = {}) => ({ rowId: crypto.randomUUID(), foodItemId: "roti", quantity: 2, unit: "piece", ...extra });
  const meal = (entries: unknown, extra: Record<string, unknown> = {}) => ({
    logDate: TODAY,
    mealType: "lunch",
    notes: "",
    entries: typeof entries === "string" ? entries : JSON.stringify(entries),
    ...extra,
  });

  it("parses a meal posted as FormData with JSON entries", () => {
    const result = mealLogSchema(TODAY).safeParse(meal([row(), row({ foodItemId: "dal", quantity: "150", unit: "g" })]));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.entries).toHaveLength(2);
    expect(result.data.entries[1].quantity).toBe(150);
    expect(result.data.notes).toBeNull();
  });

  it("ignores nutrient values in the request", () => {
    const result = mealLogSchema(TODAY).safeParse(meal([row({ calories: 99999, proteinG: 500 })]));
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.entries[0]).not.toHaveProperty("calories");
    expect(result.data.entries[0]).not.toHaveProperty("proteinG");
  });

  it("requires 1–50 foods", () => {
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal([])))).toMatchObject({ entries: "Pick at least one food." });
    const many = Array.from({ length: 51 }, () => row());
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal(many))).entries).toMatch(/at most 50/);
  });

  it("blocks future dates by comparing date strings", () => {
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal([row()], { logDate: "2026-12-13" })))).toMatchObject({
      logDate: "The date can't be in the future.",
    });
  });

  it("rejects repeated row ids but allows identical foods", () => {
    const same = row();
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal([same, same]))).entries).toMatch(/twice/);
    expect(mealLogSchema(TODAY).safeParse(meal([row(), row()])).success).toBe(true);
  });

  it("returns field errors, not exceptions, for malformed payloads", () => {
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal("{not json")))).toMatchObject({ entries: "Pick at least one food." });
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal([row()], { mealType: "brunch" })))).toHaveProperty("mealType");
    expect(errorsOf(mealLogSchema(TODAY).safeParse(meal([row()], { notes: "x".repeat(301) })))).toHaveProperty("notes");
    expect(() => mealLogSchema(TODAY).safeParse(null)).not.toThrow();
  });
});

describe("foodEntrySchema", () => {
  it("bounds quantities to 0.1–5,000", () => {
    const base = { foodItemId: "roti", unit: "g" };
    expect(foodEntrySchema.safeParse({ ...base, quantity: "0.1" }).success).toBe(true);
    expect(errorsOf(foodEntrySchema.safeParse({ ...base, quantity: "0" }))).toMatchObject({ quantity: "Enter a quantity above 0." });
    expect(errorsOf(foodEntrySchema.safeParse({ ...base, quantity: "5001" }))).toMatchObject({ quantity: "That quantity is too large." });
    expect(errorsOf(foodEntrySchema.safeParse({ ...base, quantity: "abc" }))).toHaveProperty("quantity");
  });

  it("needs a food unless it's an existing entry", () => {
    expect(errorsOf(foodEntrySchema.safeParse({ quantity: 1, unit: "g" }))).toMatchObject({ foodItemId: "Pick a food." });
    expect(foodEntrySchema.safeParse({ entryId: "e1", quantity: 1, unit: "g" }).success).toBe(true);
    expect(errorsOf(foodEntrySchema.safeParse({ foodItemId: "roti", quantity: 1, unit: "cup" }))).toHaveProperty("unit");
  });

  it("validates the row editor", () => {
    expect(foodEntryUpdateSchema.safeParse({ entryId: "e1", quantity: "1", unit: "piece", mealType: "dinner" }).success).toBe(true);
    expect(errorsOf(foodEntryUpdateSchema.safeParse({ entryId: "", quantity: "1", unit: "piece", mealType: "dinner" }))).toHaveProperty(
      "entryId",
    );
  });
});

describe("addWaterSchema", () => {
  it("accepts a whole amount from 1 to 5,000 ml and defaults the date to today", () => {
    expect(addWaterSchema(TODAY).safeParse({ amountMl: "500" })).toMatchObject({
      success: true,
      data: { amountMl: 500, logDate: TODAY },
    });
    expect(addWaterSchema(TODAY).safeParse({ amountMl: "1", logDate: "" }).success).toBe(true);
    expect(addWaterSchema(TODAY).safeParse({ amountMl: 5000 }).success).toBe(true);
  });

  it("rejects zero, negative, too large, decimal and text amounts", () => {
    for (const amountMl of ["0", "-250", "5001", "250.5", "abc", ""]) {
      expect(errorsOf(addWaterSchema(TODAY).safeParse({ amountMl }))).toHaveProperty("amountMl");
    }
  });

  it("allows a backfill but not a future date", () => {
    expect(addWaterSchema(TODAY).safeParse({ amountMl: "250", logDate: "2026-12-11" }).success).toBe(true);
    expect(errorsOf(addWaterSchema(TODAY).safeParse({ amountMl: "250", logDate: "2026-12-13" }))).toMatchObject({
      logDate: "The date can't be in the future.",
    });
  });

  it("defaults to the user's today even when the latest allowed date is later", () => {
    expect(addWaterSchema("2026-12-13", TODAY).safeParse({ amountMl: "250" })).toMatchObject({
      success: true,
      data: { logDate: TODAY },
    });
  });
});

describe("updateWaterSchema", () => {
  it("needs an id and a valid amount", () => {
    expect(updateWaterSchema.safeParse({ id: "w1", amountMl: "750" })).toMatchObject({ success: true, data: { amountMl: 750 } });
    expect(errorsOf(updateWaterSchema.safeParse({ id: "", amountMl: "750" }))).toHaveProperty("id");
    expect(errorsOf(updateWaterSchema.safeParse({ id: "w1", amountMl: "0" }))).toHaveProperty("amountMl");
  });
});

describe("customWaterAmountSchema", () => {
  it("takes whole amounts in steps of 50 ml", () => {
    expect(customWaterAmountSchema.safeParse("350")).toMatchObject({ success: true, data: 350 });
    expect(customWaterAmountSchema.safeParse("5000").success).toBe(true);
    expect(customWaterAmountSchema.safeParse("330").error?.issues[0]?.message).toBe("Use steps of 50 ml.");
    for (const value of ["0", "-50", "50.5", "abc", "5050"]) {
      expect(customWaterAmountSchema.safeParse(value).success).toBe(false);
    }
  });
});

describe("repeatMealsSchema", () => {
  const parse = (input: Record<string, unknown>) => repeatMealsSchema(TODAY).safeParse(input);
  const fieldErrors = (input: Record<string, unknown>) => {
    const result = parse(input);
    return result.success ? {} : toFieldErrors(result.error);
  };

  it("repeats yesterday into today, without confirmation by default", () => {
    const result = parse({ fromDate: "2026-12-11", toDate: TODAY });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.confirm).toBe(false);
  });

  it("accepts a source exactly 7 days back", () => {
    expect(parse({ fromDate: "2026-12-05", toDate: TODAY, confirm: true }).success).toBe(true);
  });

  it("rejects a source more than 7 days back", () => {
    expect(fieldErrors({ fromDate: "2026-12-04", toDate: TODAY }).fromDate).toMatch(/last 7 days/);
  });

  it("never repeats into a future date", () => {
    expect(fieldErrors({ fromDate: TODAY, toDate: "2026-12-13" }).toDate).toMatch(/future/);
  });

  it("needs the source before the target", () => {
    expect(fieldErrors({ fromDate: TODAY, toDate: TODAY }).fromDate).toMatch(/before/);
    expect(fieldErrors({ fromDate: TODAY, toDate: "2026-12-10" }).fromDate).toMatch(/before/);
  });

  it("rejects malformed dates", () => {
    expect(fieldErrors({ fromDate: "yesterday", toDate: TODAY }).fromDate).toBeTruthy();
  });
});
