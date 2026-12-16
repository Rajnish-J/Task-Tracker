import { describe, expect, it } from "vitest";

import {
  aboutYouSchema,
  activityLogSchema,
  waterLogSchema,
  bodyMetricSchema,
  boundedNumberSchema,
  cuidSchema,
  customWaterAmountSchema,
  formDataToObject,
  healthRangeSchema,
  isoDateSchema,
  mealTypeSchema,
  mergeStepsSchema,
  positiveNumberSchema,
  settingsSectionSchema,
  updateHealthSettingsSchema,
  foodEntrySchema,
  updateFoodEntrySchema,
  goalWeightIssue,
  mealLogSchema,
  saveOnboardingSchema,
  profileSettingsSchema,
  repeatMealsSchema,
  targetsSchemaFor,
  toFieldErrors,
  updateWaterSchema,
} from "@/lib/health/validation";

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

describe("saveOnboardingSchema", () => {
  it("parses FormData strings into numbers", () => {
    const result = saveOnboardingSchema(TODAY).parse(VALID_ONBOARDING);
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
    expect(errorsOf(saveOnboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, targetWeightKg: "80" }))).toHaveProperty(
      "targetWeightKg",
    );
    expect(errorsOf(saveOnboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, targetWeightKg: "" }))).toHaveProperty(
      "targetWeightKg",
    );
    expect(
      saveOnboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, goal: "maintain", targetWeightKg: "" }).success,
    ).toBe(true);
  });

  it("bounds the target weight to 30–300 kg", () => {
    expect(
      errorsOf(saveOnboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, goal: "maintain", targetWeightKg: "301" })),
    ).toHaveProperty("targetWeightKg");
  });

  it("only offers the four weekly rates", () => {
    expect(errorsOf(saveOnboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, weeklyRateKg: "2" }))).toHaveProperty(
      "weeklyRateKg",
    );
  });

  it("enforces the calorie floor", () => {
    expect(errorsOf(saveOnboardingSchema(TODAY).safeParse({ ...VALID_ONBOARDING, calorieTarget: "1400" }))).toHaveProperty(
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

  it("rejects nutrient values in a row (the server computes them)", () => {
    const result = mealLogSchema(TODAY).safeParse(meal([row({ calories: 99999, proteinG: 500 })]));
    expect(result.success).toBe(false);
    expect(errorsOf(result)).toHaveProperty("entries");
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
    expect(updateFoodEntrySchema.safeParse({ entryId: "e1", quantity: "1", unit: "piece", mealType: "dinner" }).success).toBe(true);
    expect(errorsOf(updateFoodEntrySchema.safeParse({ entryId: "", quantity: "1", unit: "piece", mealType: "dinner" }))).toHaveProperty(
      "entryId",
    );
  });
});

describe("waterLogSchema", () => {
  it("accepts a whole amount from 1 to 5,000 ml and defaults the date to today", () => {
    expect(waterLogSchema(TODAY).safeParse({ amountMl: "500" })).toMatchObject({
      success: true,
      data: { amountMl: 500, logDate: TODAY },
    });
    expect(waterLogSchema(TODAY).safeParse({ amountMl: "1", logDate: "" }).success).toBe(true);
    expect(waterLogSchema(TODAY).safeParse({ amountMl: 5000 }).success).toBe(true);
  });

  it("rejects zero, negative, too large, decimal and text amounts", () => {
    for (const amountMl of ["0", "-250", "5001", "250.5", "abc", ""]) {
      expect(errorsOf(waterLogSchema(TODAY).safeParse({ amountMl }))).toHaveProperty("amountMl");
    }
  });

  it("allows a backfill but not a future date", () => {
    expect(waterLogSchema(TODAY).safeParse({ amountMl: "250", logDate: "2026-12-11" }).success).toBe(true);
    expect(errorsOf(waterLogSchema(TODAY).safeParse({ amountMl: "250", logDate: "2026-12-13" }))).toMatchObject({
      logDate: "The date can't be in the future.",
    });
  });

  it("defaults to the user's today even when the latest allowed date is later", () => {
    expect(waterLogSchema("2026-12-13", TODAY).safeParse({ amountMl: "250" })).toMatchObject({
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

// ---------------------------------------------------------------------------
// Spec 10 HT-VALID-01: primitives and catalog-wide rules
// ---------------------------------------------------------------------------

describe("primitives", () => {
  it("isoDateSchema accepts real calendar days only", () => {
    expect(isoDateSchema.safeParse("2024-02-29").success).toBe(true);
    expect(isoDateSchema.safeParse(" 2026-12-12 ").success).toBe(true);
    expect(isoDateSchema.safeParse("2026-02-29").success).toBe(false);
    expect(isoDateSchema.safeParse("2026-2-1").success).toBe(false);
    expect(isoDateSchema.safeParse("12/12/2026").success).toBe(false);
    expect(isoDateSchema.safeParse(20261212).success).toBe(false);
  });

  it("cuidSchema accepts cuid2-shaped ids and nothing else", () => {
    expect(cuidSchema().safeParse("tz4a98xxat96iws9zmbrgj3a").success).toBe(true);
    expect(cuidSchema().safeParse("").success).toBe(false);
    expect(cuidSchema().safeParse("a".repeat(65)).success).toBe(false);
    expect(cuidSchema().safeParse("abc' OR 1=1").success).toBe(false);
    expect(cuidSchema().safeParse("ABC").success).toBe(false);
    expect(cuidSchema("Gone.").safeParse(42).error?.issues[0]?.message).toBe("Gone.");
  });

  it("number fields reject partly numeric strings instead of truncating them", () => {
    const positive = positiveNumberSchema("quantity");
    expect(positive.safeParse("12").data).toBe(12);
    expect(positive.safeParse("12abc").success).toBe(false);
    expect(positive.safeParse("0").success).toBe(false);
    expect(positive.safeParse("Infinity").success).toBe(false);
    expect(positive.safeParse("").success).toBe(false);

    const bounded = boundedNumberSchema("height", "cm", { min: 100, max: 250 });
    expect(bounded.safeParse("100").success).toBe(true);
    expect(bounded.safeParse("250").success).toBe(true);
    expect(bounded.safeParse("99.9").error?.issues[0]?.message).toBe("Height must be between 100 and 250 cm.");
    expect(bounded.safeParse("250.1").success).toBe(false);
    expect(bounded.safeParse("1e2").success).toBe(true);
    expect(bounded.safeParse("17O").success).toBe(false);
  });

  it("enum schemas follow the constants arrays", () => {
    expect(healthRangeSchema.options).toEqual(["1d", "3d", "5d", "7d", "14d", "30d"]);
    expect(healthRangeSchema.safeParse("2d").success).toBe(false);
    expect(mealTypeSchema.safeParse("brunch").success).toBe(false);
    expect(settingsSectionSchema.safeParse("targets").success).toBe(true);
    expect(settingsSectionSchema.safeParse("team").success).toBe(false);
  });
});

describe("log dates", () => {
  const weigh = (logDate: string) => bodyMetricSchema(TODAY).safeParse({ logDate, weightKg: "70" });

  it("accepts today and up to 5 years back, not the future or older", () => {
    expect(weigh(TODAY).success).toBe(true);
    expect(weigh("2021-12-12").success).toBe(true);
    expect(errorsOf(weigh("2021-12-11"))).toEqual({ logDate: "The date can't be more than 5 years ago." });
    expect(errorsOf(weigh("2026-12-13"))).toEqual({ logDate: "The date can't be in the future." });
    expect(errorsOf(weigh("not a date"))).toEqual({ logDate: "Choose a valid date." });
  });

  it("applies the same window to water, activity and meals", () => {
    expect(waterLogSchema(TODAY).safeParse({ amountMl: "250", logDate: "2020-01-01" }).success).toBe(false);
    expect(
      activityLogSchema(TODAY).safeParse({ type: "walking", steps: "1000", logDate: "2020-01-01" }).success,
    ).toBe(false);
  });
});

describe("unknown keys", () => {
  it("object schemas drop keys they don't know, so a posted userId is never read", () => {
    const parsed = waterLogSchema(TODAY).safeParse({ amountMl: "250", userId: "someone-else" });
    expect(parsed.success).toBe(true);
    expect(parsed.data).not.toHaveProperty("userId");
  });

  it("JSON payloads built by the app reject unknown keys", () => {
    expect(mergeStepsSchema.safeParse({ logDate: TODAY, ids: ["a1", "a2"] }).success).toBe(true);
    expect(mergeStepsSchema.safeParse({ logDate: TODAY, ids: ["a1", "a2"], userId: "x" }).success).toBe(false);
    expect(repeatMealsSchema(TODAY).safeParse({ fromDate: "2026-12-11", toDate: TODAY, userId: "x" }).success).toBe(false);
    expect(foodEntrySchema.safeParse({ foodItemId: "roti", quantity: 1, unit: "g", calories: 5 }).success).toBe(false);
  });

  it("mergeStepsSchema needs 2–100 well-formed ids", () => {
    expect(mergeStepsSchema.safeParse({ logDate: TODAY, ids: ["a1"] }).success).toBe(false);
    expect(mergeStepsSchema.safeParse({ logDate: TODAY, ids: Array.from({ length: 101 }, (_, i) => `a${i}`) }).success).toBe(false);
    expect(mergeStepsSchema.safeParse({ logDate: TODAY, ids: ["a1", "A 2"] }).success).toBe(false);
  });

  it("formDataToObject keeps the first value of each field and drops React's action keys", () => {
    const form = new FormData();
    form.append("amountMl", "250");
    form.append("amountMl", "500");
    form.append("$ACTION_ID_abc", "");
    expect(formDataToObject(form)).toEqual({ amountMl: "250" });
  });
});

describe("updateHealthSettingsSchema", () => {
  const schema = updateHealthSettingsSchema(TODAY, "female");

  it("parses each section by its hidden field", () => {
    expect(schema.safeParse({ section: "units", unitSystem: "metric" }).success).toBe(true);
    expect(schema.safeParse({ section: "activity", activityLevel: "light" }).success).toBe(true);
    expect(
      schema.safeParse({ section: "profile", dateOfBirth: "1990-01-01", sex: "female", heightCm: "165" }).success,
    ).toBe(true);
  });

  it("rejects an unknown section", () => {
    expect(schema.safeParse({ section: "team", unitSystem: "metric" }).success).toBe(false);
  });

  it("keeps the calorie floor for the stored sex on the targets section", () => {
    const targets = Object.fromEntries(Object.entries(VALID_ONBOARDING).filter(([key]) => key.endsWith("Target") || key.endsWith("TargetG") || key.endsWith("Ml") || key === "sugarLimitG"));
    expect(schema.safeParse({ section: "targets", ...targets, calorieTarget: "1200" }).success).toBe(true);
    expect(errorsOf(schema.safeParse({ section: "targets", ...targets, calorieTarget: "1199" }))).toHaveProperty("calorieTarget");
    const male = updateHealthSettingsSchema(TODAY, "male");
    expect(errorsOf(male.safeParse({ section: "targets", ...targets, calorieTarget: "1400" }))).toHaveProperty("calorieTarget");
  });
});

describe("target bounds (spec 10 §3)", () => {
  const targets = (overrides: Record<string, string>) =>
    targetsSchemaFor("male").safeParse({
      calorieTarget: "2200",
      proteinTargetG: "150",
      carbTargetG: "250",
      fatTargetG: "70",
      fiberTargetG: "30",
      sugarLimitG: "50",
      waterTargetMl: "3000",
      stepTarget: "8000",
      ...overrides,
    });

  it("keeps the water target within 500–10,000 ml", () => {
    expect(targets({ waterTargetMl: "500" }).success).toBe(true);
    expect(errorsOf(targets({ waterTargetMl: "499" }))).toEqual({ waterTargetMl: "The water target must be at least 500 ml." });
    expect(targets({ waterTargetMl: "10001" }).success).toBe(false);
  });

  it("keeps the step target within 1,000–50,000", () => {
    expect(targets({ stepTarget: "1000" }).success).toBe(true);
    expect(targets({ stepTarget: "50000" }).success).toBe(true);
    expect(targets({ stepTarget: "999" }).success).toBe(false);
    expect(targets({ stepTarget: "50001" }).success).toBe(false);
  });
});

describe("activity and weigh-in time", () => {
  const walk = { type: "walking", steps: "1000", logDate: TODAY };
  const weigh = { logDate: TODAY, weightKg: "70" };

  it("accepts HH:mm and reads blank as no time", () => {
    for (const [schema, values] of [[activityLogSchema(TODAY), walk], [bodyMetricSchema(TODAY), weigh]] as const) {
      expect(schema.parse({ ...values, time: "07:30" }).time).toBe("07:30");
      expect(schema.parse({ ...values, time: "" }).time).toBeUndefined();
      expect(schema.parse(values).time).toBeUndefined();
      expect(schema.safeParse({ ...values, time: "7:30" }).success).toBe(false);
    }
  });
});
