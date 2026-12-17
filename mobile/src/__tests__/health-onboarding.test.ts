import { calculate, emptyValues, stepOfField, targetValues, validateStep } from "~/lib/health/onboarding";

const today = "2026-12-17";
const filled = () => ({
  ...emptyValues(), dateOfBirth: "1995-04-02", sex: "male" as const, heightCm: "175", currentWeightKg: "80",
  goal: "lose" as const, targetWeightKg: "72", weeklyRateKg: "0.5", activityLevel: "moderate" as const,
});

describe("onboarding", () => {
  it("rejects an empty About step with field errors", () => {
    const e = validateStep(0, emptyValues(), today);
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["dateOfBirth", "sex", "heightCm", "currentWeightKg"]));
  });

  it("accepts a complete About step", () => {
    expect(validateStep(0, filled(), today)).toEqual({});
  });

  it("flags a target weight on the wrong side of the goal", () => {
    expect(validateStep(1, { ...filled(), targetWeightKg: "90" }, today).targetWeightKg).toBeTruthy();
  });

  it("calculates targets and they pass the targets step", () => {
    const v = filled();
    const calc = calculate(v, today);
    expect(calc?.calorieTarget).toBeGreaterThan(1000);
    expect(validateStep(3, { ...v, ...targetValues(calc!) }, today)).toEqual({});
  });

  it("returns no calculation while answers are missing", () => {
    expect(calculate(emptyValues(), today)).toBeNull();
  });

  it("maps fields to their step", () => {
    expect(stepOfField("heightCm")).toBe(0);
    expect(stepOfField("goal")).toBe(1);
    expect(stepOfField("activityLevel")).toBe(2);
    expect(stepOfField("stepTarget")).toBe(3);
  });
});
