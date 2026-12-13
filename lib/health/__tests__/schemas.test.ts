import { describe, expect, it } from "vitest";

import {
  aboutYouSchema,
  bodyMetricSchema,
  goalWeightIssue,
  onboardingSchema,
  profileSettingsSchema,
  targetsSchemaFor,
  toFieldErrors,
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
