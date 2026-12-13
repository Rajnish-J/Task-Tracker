import { describe, expect, it } from "vitest";

import {
  activityFields,
  describeActivity,
  formatMinutes,
  incompatibleFields,
  suggestDistanceKm,
} from "@/lib/health/activity";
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
