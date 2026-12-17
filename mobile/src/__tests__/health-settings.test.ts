import { exportFileName, sectionBody, settingsFromProfile, validateSection } from "~/lib/health/settings";

const profile = {
  dateOfBirth: "1995-04-02", sex: "male", heightCm: 175, currentWeightKg: 80, targetWeightKg: 72, goal: "lose", weeklyRateKg: 0.5, activityLevel: "moderate",
  calorieTarget: 2000, proteinTargetG: 120, carbTargetG: 220, fatTargetG: 60, fiberTargetG: 30, sugarLimitG: 50, waterTargetMl: 2800, stepTarget: 9000,
};
const today = "2026-12-17";

describe("health settings", () => {
  it("fills every field from the profile", () => {
    const v = settingsFromProfile(profile);
    expect(v).toMatchObject({ dateOfBirth: "1995-04-02", heightCm: "175", calorieTarget: "2000", weeklyRateKg: "0.5" });
  });
  it("sends one section with only its fields", () => {
    const v = settingsFromProfile(profile);
    expect(sectionBody("activity", v)).toEqual({ section: "activity", activityLevel: "moderate" });
    expect(Object.keys(sectionBody("profile", v))).toEqual(["section", "dateOfBirth", "sex", "heightCm"]);
  });
  it("accepts a profile as saved and rejects bad values", () => {
    const v = settingsFromProfile(profile);
    for (const s of ["profile", "goal", "activity", "targets", "units"] as const) expect(validateSection(s, v, today)).toEqual({});
    expect(validateSection("profile", { ...v, heightCm: "5" }, today).heightCm).toBeTruthy();
    expect(validateSection("targets", { ...v, calorieTarget: "300" }, today).calorieTarget).toBeTruthy();
  });
  it("names the export file by day", () => {
    expect(exportFileName("csv", today)).toBe("health-export-2026-12-17.csv");
  });
});
