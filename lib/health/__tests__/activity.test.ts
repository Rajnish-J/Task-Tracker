import { describe, expect, it } from "vitest";

import {
  activityFields,
  describeActivity,
  formatMinutes,
  incompatibleFields,
  suggestDistanceKm,
} from "@/lib/health/activity";
import {
  autoCaloriesBurned,
  estimateCaloriesBurned,
  estimateDurationFromSteps,
  MET_TABLE,
  resolveBurnWeight,
  wasEstimatedFromSteps,
} from "@/lib/health/calculations";
import { ACTIVITY_TYPE_VALUES, INTENSITY_VALUES } from "@/lib/health/constants";
import { ACTIVITY_REQUIRED_MESSAGES, activityLogSchema, toFieldErrors } from "@/lib/health/schemas";

const TODAY = "2026-12-13";
const schema = activityLogSchema(TODAY);

function errorsOf(input: Record<string, unknown>) {
  const result = schema.safeParse(input);
  return result.success ? {} : toFieldErrors(result.error);
}

// ---------------------------------------------------------------------------
// HT-ACT-01 · Activity logging form
// ---------------------------------------------------------------------------

describe("activityLogSchema (HT-ACT-01)", () => {
  it("saves a steps-only walk without a duration", () => {
    expect(schema.safeParse({ type: "walking", steps: "8000" })).toMatchObject({
      success: true,
      data: { type: "walking", steps: 8000, durationMin: null, distanceKm: null, logDate: TODAY, intensity: "moderate" },
    });
  });

  it("lets steps and a duration coexist on a walk", () => {
    expect(schema.safeParse({ type: "walking", steps: "6000", durationMin: "60" }).success).toBe(true);
  });

  it("needs steps or a duration for walking, jogging and running", () => {
    for (const type of ["walking", "jogging", "running"]) {
      expect(errorsOf({ type })).toEqual({ steps: ACTIVITY_REQUIRED_MESSAGES.stepsOrDuration });
    }
    expect(schema.safeParse({ type: "running", durationMin: "30" }).success).toBe(true);
  });

  it("needs a duration for every workout type", () => {
    for (const type of ["cycling", "gym", "yoga", "swimming"]) {
      expect(errorsOf({ type })).toEqual({ durationMin: ACTIVITY_REQUIRED_MESSAGES.duration });
      expect(schema.safeParse({ type, durationMin: "45" }).success).toBe(true);
    }
  });

  it("needs a note for other", () => {
    expect(errorsOf({ type: "other", durationMin: "20" })).toEqual({ notes: ACTIVITY_REQUIRED_MESSAGES.otherNotes });
    expect(schema.safeParse({ type: "other", durationMin: "20", notes: "Climbing" }).success).toBe(true);
  });

  it("allows distance without a duration and a duration without a distance", () => {
    expect(schema.safeParse({ type: "walking", steps: "5000", distanceKm: "4" }).success).toBe(true);
    expect(schema.safeParse({ type: "cycling", durationMin: "40" }).success).toBe(true);
  });

  it("does not preselect a type", () => {
    expect(errorsOf({ steps: "100" })).toHaveProperty("type");
  });

  it("rejects future dates and accepts a backfill", () => {
    expect(errorsOf({ type: "walking", steps: "100", logDate: "2026-12-14" })).toHaveProperty("logDate");
    expect(schema.safeParse({ type: "walking", steps: "100", logDate: "2026-12-01" }).success).toBe(true);
  });

  it("treats a blank calorie field as no override", () => {
    expect(schema.safeParse({ type: "gym", durationMin: "45", caloriesBurned: "" })).toMatchObject({
      success: true,
      data: { caloriesBurned: null },
    });
  });
});

describe("activity form fields", () => {
  it("shows steps only for step types and hides distance for gym and yoga", () => {
    expect(activityFields("walking")).toEqual({ steps: true, distance: true, durationRequired: false });
    expect(activityFields("cycling")).toEqual({ steps: false, distance: true, durationRequired: true });
    expect(activityFields("gym")).toEqual({ steps: false, distance: false, durationRequired: true });
  });

  it("lists the filled fields a new type would clear", () => {
    expect(incompatibleFields({ steps: "5000", distanceKm: "4" }, "gym")).toEqual(["steps", "distanceKm"]);
    expect(incompatibleFields({ steps: "5000", distanceKm: "" }, "cycling")).toEqual(["steps"]);
    expect(incompatibleFields({ steps: "", distanceKm: "" }, "gym")).toEqual([]);
    expect(incompatibleFields({ steps: "5000", distanceKm: "4" }, "running")).toEqual([]);
  });

  it("suggests 0.0008 km a step", () => {
    expect(suggestDistanceKm(8000)).toBe(6.4);
    expect(suggestDistanceKm(1234)).toBe(0.99);
  });

  it("describes entries for toasts", () => {
    expect(describeActivity({ type: "walking", steps: 8000, durationMin: null })).toBe("8,000 steps");
    expect(describeActivity({ type: "running", steps: 4000, durationMin: 30 })).toBe("30 min of running");
    expect(formatMinutes(90)).toBe("1 h 30 min");
    expect(formatMinutes(120)).toBe("2 h");
  });
});

// ---------------------------------------------------------------------------
// HT-ACT-02 · MET-based calorie burn
// ---------------------------------------------------------------------------

describe("estimateCaloriesBurned (HT-ACT-02)", () => {
  // MET × 70 kg × 0.5 h, rounded.
  const AT_70KG_30MIN = {
    walking: { low: 88, moderate: 123, high: 175 },
    jogging: { low: 210, moderate: 280, high: 350 },
    running: { low: 291, moderate: 385, high: 490 },
    cycling: { low: 140, moderate: 280, high: 420 },
    gym: { low: 123, moderate: 175, high: 245 },
    yoga: { low: 70, moderate: 105, high: 140 },
    swimming: { low: 175, moderate: 245, high: 350 },
    other: { low: 105, moderate: 175, high: 245 },
  } as const;

  it("covers every type and intensity at 70 kg for 30 minutes", () => {
    for (const type of ACTIVITY_TYPE_VALUES) {
      for (const intensity of INTENSITY_VALUES) {
        expect(estimateCaloriesBurned({ type, intensity, durationMin: 30, weightKg: 70 }), `${type}/${intensity}`).toBe(
          AT_70KG_30MIN[type][intensity],
        );
      }
    }
  });

  it("estimates a moderate 30-minute run at 70 kg as 385 kcal", () => {
    expect(MET_TABLE.running.moderate).toBe(11);
    expect(estimateCaloriesBurned({ type: "running", intensity: "moderate", durationMin: 30, weightKg: 70 })).toBe(385);
  });

  it("gives a plausible burn for a 30-minute jog at 70 kg", () => {
    const kcal = estimateCaloriesBurned({ type: "jogging", intensity: "moderate", durationMin: 30, weightKg: 70 });
    expect(kcal).toBeGreaterThan(150);
    expect(kcal).toBeLessThan(500);
  });

  it("changes with the weight", () => {
    const at = (weightKg: number) => estimateCaloriesBurned({ type: "cycling", intensity: "moderate", durationMin: 60, weightKg });
    expect(at(60)).toBe(480);
    expect(at(90)).toBe(720);
  });

  it("gives no burn without a duration", () => {
    expect(estimateCaloriesBurned({ type: "running", intensity: "high", durationMin: null, weightKg: 70 })).toBeNull();
    expect(estimateCaloriesBurned({ type: "running", intensity: "high", durationMin: 0, weightKg: 70 })).toBeNull();
  });

  it("never goes past 10,000 kcal", () => {
    expect(estimateCaloriesBurned({ type: "running", intensity: "high", durationMin: 1440, weightKg: 400 })).toBe(10000);
  });
});

describe("burn weight and auto burn", () => {
  it("prefers the latest weigh-in, then the profile, then 70 kg", () => {
    expect(resolveBurnWeight(82.4, 85)).toEqual({ weightKg: 82.4, source: "weigh-in" });
    expect(resolveBurnWeight(null, 85)).toEqual({ weightKg: 85, source: "profile" });
    expect(resolveBurnWeight(undefined, null)).toEqual({ weightKg: 70, source: "default" });
  });

  it("estimates a steps-only walk only when asked", () => {
    const walk = { type: "walking", intensity: "moderate", steps: 6000, durationMin: null } as const;
    expect(autoCaloriesBurned(walk, 70)).toBeNull();
    // 6,000 steps = 60 min at the moderate walking MET.
    expect(estimateDurationFromSteps(6000)).toBe(60);
    expect(autoCaloriesBurned({ ...walk, estimateFromSteps: true }, 70)).toBe(245);
  });

  it("uses the duration when there is one", () => {
    expect(autoCaloriesBurned({ type: "gym", intensity: "high", steps: null, durationMin: 60 }, 80)).toBe(560);
  });

  it("recognises a stored estimate from steps", () => {
    expect(wasEstimatedFromSteps({ durationMin: null, caloriesBurned: 245, caloriesBurnedManual: false })).toBe(true);
    expect(wasEstimatedFromSteps({ durationMin: null, caloriesBurned: 245, caloriesBurnedManual: true })).toBe(false);
    expect(wasEstimatedFromSteps({ durationMin: 30, caloriesBurned: 245, caloriesBurnedManual: false })).toBe(false);
    expect(wasEstimatedFromSteps({ durationMin: null, caloriesBurned: null, caloriesBurnedManual: false })).toBe(false);
  });
});
