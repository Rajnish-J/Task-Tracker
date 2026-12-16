import { describe, expect, it } from "vitest";

import {
  activityFields,
  checkActivityConsistency,
  describeActivity,
  formatKm,
  formatMinutes,
  incompatibleFields,
  mergeableStepEntries,
  parseActivityTypeFilter,
  planStepMerge,
  stepHistoryFrom,
  stepTarget,
  suggestDistanceKm,
  summarizeActivity,
  summarizeSteps,
  type ActivityEntryRow,
  compareActivityEntriesDesc,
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
import { addDaysIso } from "@/lib/health/dates";
import { ACTIVITY_REQUIRED_MESSAGES, activityLogSchema, toFieldErrors } from "@/lib/health/validation";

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

// ---------------------------------------------------------------------------
// HT-ACT-03 · Steps detail page
// ---------------------------------------------------------------------------

let rowId = 0;
function row(logDate: string, fields: Partial<ActivityEntryRow> = {}): ActivityEntryRow {
  rowId += 1;
  return {
    id: `a${rowId}`,
    logDate,
    type: "walking",
    steps: null,
    durationMin: null,
    distanceKm: null,
    intensity: "moderate",
    caloriesBurned: null,
    caloriesBurnedManual: false,
    notes: null,
    createdAt: `${logDate}T0${rowId % 10}:00:00.000Z`,
    ...fields,
  };
}

const day = (offset: number) => addDaysIso(TODAY, offset);

describe("summarizeSteps (HT-ACT-03)", () => {
  it("sums several entries a day and zero-fills days without steps", () => {
    const summary = summarizeSteps(
      [row(day(0), { steps: 3000 }), row(day(0), { steps: 2500 }), row(day(-2), { steps: 9000 })],
      day(-2),
      day(0),
      8000,
    );
    expect(summary.series).toEqual([
      { date: day(-2), value: 9000 },
      { date: day(-1), value: 0 },
      { date: day(0), value: 5500 },
    ]);
    expect(summary.total).toBe(14500);
    expect(summary.average).toBeCloseTo(14500 / 3);
    expect(summary.entries.map((entry) => entry.steps)).toEqual([2500, 3000, 9000]);
  });

  it("ignores rows without steps (workouts)", () => {
    const summary = summarizeSteps([row(day(0), { type: "gym", durationMin: 45 })], day(0), day(0), 8000);
    expect(summary.total).toBe(0);
    expect(summary.entries).toEqual([]);
    expect(summary.best).toBeNull();
  });

  it("finds the best day and consistency for 7, 14 and 30 days", () => {
    // Target met every third day, best day 10 days ago.
    const rows = Array.from({ length: 30 }, (_, i) =>
      row(day(-i), { steps: i === 10 ? 15000 : i % 3 === 0 ? 8000 : 4000 }),
    );
    const at = (days: number) => summarizeSteps(rows, day(-(days - 1)), day(0), 8000, stepHistoryFrom(day(-(days - 1)), day(0)));

    const week = at(7);
    expect(week.best).toEqual({ date: day(0), value: 8000 });
    expect(week.daysMet).toBe(3); // days 0, 3, 6
    expect(week.consistencyPct).toBe(43);

    const fortnight = at(14);
    expect(fortnight.best).toEqual({ date: day(-10), value: 15000 });
    expect(fortnight.daysMet).toBe(6); // 0, 3, 6, 9, 10, 12
    expect(fortnight.consistencyPct).toBe(43);

    const month = at(30);
    expect(month.daysMet).toBe(11); // ten multiples of 3 below 30, plus day 10
    expect(month.consistencyPct).toBe(37);
  });

  it("counts the streak back from today, and a day without steps breaks it", () => {
    const rows = [row(day(0), { steps: 9000 }), row(day(-1), { steps: 8000 }), row(day(-3), { steps: 12000 })];
    const summary = summarizeSteps(rows, day(-6), day(0), 8000, day(-29));
    expect(summary.streak).toBe(2);
    expect(summary.streakCapped).toBe(false);
  });

  it("treats today as in progress for the streak", () => {
    const rows = [row(day(0), { steps: 1200 }), row(day(-1), { steps: 8000 }), row(day(-2), { steps: 8100 })];
    expect(summarizeSteps(rows, day(0), day(0), 8000, day(-29)).streak).toBe(2);
  });

  it("reports a streak that reaches the start of the loaded history as capped", () => {
    const rows = Array.from({ length: 30 }, (_, i) => row(day(-i), { steps: 10000 }));
    const summary = summarizeSteps(rows, day(-6), day(0), 8000, day(-29));
    expect(summary.streak).toBe(30);
    expect(summary.streakCapped).toBe(true);
  });

  it("averages the last 7 days from history, even for a 1-day range", () => {
    const rows = Array.from({ length: 7 }, (_, i) => row(day(-i), { steps: 7000 }));
    const summary = summarizeSteps(rows, day(0), day(0), 8000, stepHistoryFrom(day(0), day(0)));
    expect(summary.total).toBe(7000);
    expect(summary.average7).toBe(7000);
    expect(summary.entries).toHaveLength(1);
  });

  it("flags a day above 100,000 steps as suspicious", () => {
    const summary = summarizeSteps(
      [row(day(0), { steps: 70000 }), row(day(0), { steps: 50000 })],
      day(0),
      day(0),
      8000,
    );
    expect(summary.suspicious).toEqual([{ date: day(0), value: 120000 }]);
  });

  it("uses the profile's step target, or 8,000", () => {
    expect(stepTarget({ stepTarget: 10000 })).toMatchObject({ value: 10000, source: "profile" });
    expect(stepTarget(null)).toMatchObject({ value: 8000, source: "default" });
  });

  it("shows a missing distance as a dash, not 0 km", () => {
    expect(formatKm(null)).toBe("—");
    expect(formatKm(0)).toBe("0 km");
    expect(formatKm(6.4)).toBe("6.4 km");
  });
});

// ---------------------------------------------------------------------------
// HT-ACT-04 · Workout detail page
// ---------------------------------------------------------------------------

describe("summarizeActivity (HT-ACT-04)", () => {
  const rows = [
    row(day(0), { type: "running", durationMin: 30, caloriesBurned: 385, distanceKm: 5 }),
    row(day(0), { type: "gym", durationMin: 45, caloriesBurned: 263 }),
    row(day(0), { type: "walking", steps: 8000 }), // steps-only: not a workout
    row(day(-3), { type: "yoga", durationMin: 60, caloriesBurned: 210 }),
    row(day(-10), { type: "running", durationMin: 40, caloriesBurned: 513 }),
    row(day(-20), { type: "swimming", durationMin: 30, caloriesBurned: null }),
  ];

  it("sums several workouts a day and leaves steps-only entries out", () => {
    const summary = summarizeActivity(rows, day(0), day(0));
    expect(summary.workouts).toBe(2);
    expect(summary.activeMinutes).toBe(75);
    expect(summary.burned).toBe(648);
    expect(summary.series).toEqual([{ date: day(0), burned: 648, minutes: 75 }]);
    expect(summary.entries.map((entry) => entry.type)).toEqual(["gym", "running"]);
  });

  it("counts the last 7 days against the weekly goal, from history", () => {
    const summary = summarizeActivity(rows, day(0), day(0));
    expect(summary.weekMinutes).toBe(135);
    expect(summary.weeklyGoal).toBe(150);
  });

  it("filters the list, totals and chart by type but keeps the breakdown whole", () => {
    const summary = summarizeActivity(rows, day(-13), day(0), "running");
    expect(summary.workouts).toBe(2);
    expect(summary.activeMinutes).toBe(70);
    expect(summary.burned).toBe(898);
    expect(summary.entries.every((entry) => entry.type === "running")).toBe(true);
    expect(summary.series.find((point) => point.date === day(-3))).toEqual({ date: day(-3), burned: 0, minutes: 0 });
    expect(summary.breakdown.map((entry) => entry.type)).toEqual(["running", "yoga", "gym"]);
  });

  it("renders a 30-day range with a zero for every quiet day", () => {
    const summary = summarizeActivity(rows, day(-29), day(0));
    expect(summary.series).toHaveLength(30);
    expect(summary.series.filter((point) => point.minutes > 0)).toHaveLength(4);
    expect(summary.workouts).toBe(5);
    // A workout without a burn adds minutes but no kcal.
    expect(summary.burned).toBe(385 + 263 + 210 + 513);
    expect(summary.activeMinutes).toBe(30 + 45 + 60 + 40 + 30);
  });

  it("handles an empty range", () => {
    const summary = summarizeActivity([], day(-6), day(0));
    expect(summary).toMatchObject({ workouts: 0, activeMinutes: 0, burned: 0, weekMinutes: 0, breakdown: [], entries: [] });
    expect(summary.series).toHaveLength(7);
  });

  it("reads ?type= and treats anything unknown as All", () => {
    expect(parseActivityTypeFilter("yoga")).toBe("yoga");
    expect(parseActivityTypeFilter("pilates")).toBeNull();
    expect(parseActivityTypeFilter(["yoga", "gym"])).toBeNull();
    expect(parseActivityTypeFilter(undefined)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// HT-ACT-05 · Validation and consistency rules
// ---------------------------------------------------------------------------

describe("activity consistency rules (HT-ACT-05)", () => {
  it("rejects 10 km in 5 minutes with a readable message", () => {
    const errors = errorsOf({ type: "running", durationMin: "5", distanceKm: "10" });
    expect(errors.distanceKm).toBe(
      "10 km in 5 min is 120 km/h, faster than 40 km/h for running. Check the distance or the duration.",
    );
  });

  it("allows up to 40 km/h on foot and 80 km/h on a bike", () => {
    expect(schema.safeParse({ type: "running", durationMin: "60", distanceKm: "40" }).success).toBe(true);
    expect(errorsOf({ type: "walking", durationMin: "60", distanceKm: "40.5" })).toHaveProperty("distanceKm");
    expect(schema.safeParse({ type: "cycling", durationMin: "60", distanceKm: "80" }).success).toBe(true);
    expect(errorsOf({ type: "cycling", durationMin: "60", distanceKm: "81" })).toHaveProperty("distanceKm");
  });

  it("has no speed limit for swimming or indoor activities", () => {
    expect(checkActivityConsistency({ type: "swimming", steps: null, durationMin: 10, distanceKm: 50 }).errors).toEqual([]);
  });

  it("allows a duration without a distance (treadmill, indoor)", () => {
    expect(schema.safeParse({ type: "running", durationMin: "30" }).success).toBe(true);
  });

  it("rejects a cadence above 300 steps a minute", () => {
    const errors = errorsOf({ type: "walking", steps: "10000", durationMin: "30" });
    expect(errors.steps).toBe("That's 333 steps a minute, more than the 300 anyone can take. Check the steps or the duration.");
  });

  it("warns above 220 steps a minute without blocking", () => {
    expect(schema.safeParse({ type: "running", steps: "7000", durationMin: "30" }).success).toBe(true);
    expect(checkActivityConsistency({ type: "running", steps: 7000, durationMin: 30, distanceKm: null })).toEqual({
      errors: [],
      warnings: ["That's 233 steps a minute, which is unusually fast. Double-check the steps and the duration."],
    });
    expect(checkActivityConsistency({ type: "running", steps: 6000, durationMin: 30, distanceKm: null }).warnings).toEqual([]);
  });

  it("rejects an entry with neither steps nor duration", () => {
    expect(errorsOf({ type: "walking", distanceKm: "3" })).toEqual({ steps: ACTIVITY_REQUIRED_MESSAGES.stepsOrDuration });
  });

  it("passes valid step-only and duration-only entries", () => {
    expect(schema.safeParse({ type: "walking", steps: "12000" }).success).toBe(true);
    expect(schema.safeParse({ type: "yoga", durationMin: "60" }).success).toBe(true);
  });

  it("does not need an intensity for a steps-only walk", () => {
    expect(schema.safeParse({ type: "walking", steps: "5000", intensity: "" })).toMatchObject({
      success: true,
      data: { intensity: "moderate" },
    });
  });

  it("enforces every field bound", () => {
    expect(errorsOf({ type: "walking", steps: "100001" })).toHaveProperty("steps");
    expect(errorsOf({ type: "walking", steps: "-1" })).toHaveProperty("steps");
    expect(errorsOf({ type: "gym", durationMin: "0" })).toHaveProperty("durationMin");
    expect(errorsOf({ type: "gym", durationMin: "1441" })).toHaveProperty("durationMin");
    expect(errorsOf({ type: "cycling", durationMin: "1440", distanceKm: "501" })).toHaveProperty("distanceKm");
    expect(errorsOf({ type: "gym", durationMin: "30", caloriesBurned: "10001" })).toHaveProperty("caloriesBurned");
    expect(errorsOf({ type: "gym", durationMin: "30", caloriesBurned: "-5" })).toHaveProperty("caloriesBurned");
    expect(errorsOf({ type: "gym", durationMin: "30", notes: "x".repeat(301) })).toHaveProperty("notes");
    expect(errorsOf({ type: "gym", durationMin: "abc" })).toHaveProperty("durationMin");
    expect(errorsOf({ type: "dancing", durationMin: "30" })).toHaveProperty("type");
    expect(errorsOf({ type: "gym", durationMin: "30", intensity: "extreme" })).toHaveProperty("intensity");
  });

  it("rounds steps and minutes to whole numbers, never storing decimals", () => {
    expect(schema.safeParse({ type: "walking", steps: "4000.6", durationMin: "29.5" })).toMatchObject({
      success: true,
      data: { steps: 4001, durationMin: 30 },
    });
  });

  it("needs notes for other", () => {
    expect(errorsOf({ type: "other", durationMin: "30", notes: "  " })).toEqual({ notes: ACTIVITY_REQUIRED_MESSAGES.otherNotes });
  });
});

// ---------------------------------------------------------------------------
// HT-ACT-06 · Edit, delete and daily merge
// ---------------------------------------------------------------------------

describe("planStepMerge (HT-ACT-06)", () => {
  const options = { today: TODAY, weightKg: 70 };

  it("sums steps, duration and distance into one row", () => {
    const plan = planStepMerge(
      [
        row(TODAY, { steps: 3000, durationMin: 30, distanceKm: 2.4 }),
        row(TODAY, { steps: 4500 }),
        row(TODAY, { steps: 1500, durationMin: 15, distanceKm: 1.25, notes: "Evening" }),
      ],
      options,
    );
    expect(plan).toEqual({
      ok: true,
      merged: {
        logDate: TODAY,
        type: "walking",
        steps: 9000,
        durationMin: 45,
        distanceKm: 3.65,
        intensity: "moderate",
        // Recomputed from the merged 45 minutes of moderate walking.
        caloriesBurned: 184,
        caloriesBurnedManual: false,
        notes: "Evening",
      },
    });
  });

  it("keeps a manual burn only when every merged row shares it", () => {
    const shared = planStepMerge(
      [
        row(TODAY, { steps: 3000, caloriesBurned: 150, caloriesBurnedManual: true }),
        row(TODAY, { steps: 4000, caloriesBurned: 150, caloriesBurnedManual: true }),
      ],
      options,
    );
    expect(shared.ok && shared.merged).toMatchObject({ caloriesBurned: 150, caloriesBurnedManual: true });

    const mixed = planStepMerge(
      [
        row(TODAY, { steps: 3000, durationMin: 30, caloriesBurned: 150, caloriesBurnedManual: true }),
        row(TODAY, { steps: 4000, durationMin: 30, caloriesBurned: 999, caloriesBurnedManual: true }),
      ],
      options,
    );
    expect(mixed.ok && mixed.merged).toMatchObject({ caloriesBurned: 245, caloriesBurnedManual: false });
  });

  it("keeps an estimate from steps when one of the rows asked for it", () => {
    const plan = planStepMerge(
      [row(TODAY, { steps: 3000, caloriesBurned: 123 }), row(TODAY, { steps: 3000 })],
      options,
    );
    // 6,000 steps = 60 minutes of moderate walking.
    expect(plan.ok && plan.merged.caloriesBurned).toBe(245);
  });

  it("gives no burn when none was asked for and there's no duration", () => {
    const plan = planStepMerge([row(TODAY, { steps: 3000 }), row(TODAY, { steps: 3000 })], options);
    expect(plan.ok && plan.merged).toMatchObject({ caloriesBurned: null, durationMin: null, distanceKm: null });
  });

  it("refuses workouts, single rows, future dates and mixed days", () => {
    expect(planStepMerge([row(TODAY, { steps: 3000 })], options).ok).toBe(false);
    expect(
      planStepMerge([row(TODAY, { steps: 3000 }), row(TODAY, { type: "gym", durationMin: 30 })], options),
    ).toMatchObject({ ok: false, message: expect.stringContaining("Workouts can't be merged") });
    expect(planStepMerge([row(day(1), { steps: 3000 }), row(day(1), { steps: 3000 })], options)).toMatchObject({
      ok: false,
      message: "Entries on future dates can't be merged.",
    });
    expect(planStepMerge([row(day(0), { steps: 3000 }), row(day(-1), { steps: 3000 })], options).ok).toBe(false);
  });

  it("refuses a merge whose result breaks a rule", () => {
    // 10,000 steps in 20 minutes is 500 steps a minute.
    const plan = planStepMerge(
      [row(TODAY, { steps: 8000 }), row(TODAY, { steps: 2000, durationMin: 20 })],
      options,
    );
    expect(plan).toMatchObject({
      ok: false,
      message:
        "Only some of these entries have a duration, so the merged entry would count 500 steps a minute. Add a duration to each entry first, or leave them separate.",
    });
    expect(planStepMerge([row(TODAY, { steps: 60000 }), row(TODAY, { steps: 50000 })], options).ok).toBe(false);
  });

  it("merges mixed types as walking and mixed intensities as moderate", () => {
    const plan = planStepMerge(
      [
        row(TODAY, { type: "running", steps: 4000, durationMin: 25, intensity: "high" }),
        row(TODAY, { type: "walking", steps: 2000, durationMin: 25, intensity: "low" }),
      ],
      options,
    );
    expect(plan.ok && plan.merged).toMatchObject({ type: "walking", intensity: "moderate" });
  });

  it("lists a day's step entries oldest first, leaving workouts out", () => {
    const rows = [
      row(TODAY, { steps: 1000, createdAt: `${TODAY}T18:00:00.000Z` }),
      row(TODAY, { type: "gym", durationMin: 30 }),
      row(TODAY, { steps: 2000, createdAt: `${TODAY}T07:00:00.000Z` }),
      row(day(-1), { steps: 5000 }),
    ];
    expect(mergeableStepEntries(rows, TODAY).map((entry) => entry.steps)).toEqual([2000, 1000]);
  });
});

describe("same-day order by time done", () => {
  it("uses the time done, else when it was saved", () => {
    const createdAt = "2026-12-16T12:00:00.000Z";
    const early = row("2026-12-16", { loggedAt: "2026-12-16T06:00:00.000Z", createdAt });
    const unrecorded = row("2026-12-16", { loggedAt: null, createdAt: "2026-12-16T09:00:00.000Z" });
    const late = row("2026-12-16", { loggedAt: "2026-12-16T11:00:00.000Z", createdAt });
    expect([early, unrecorded, late].sort(compareActivityEntriesDesc)).toEqual([late, unrecorded, early]);
  });
});
