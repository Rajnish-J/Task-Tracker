import { describe, expect, it } from "vitest";

import { addDaysIso } from "@/lib/health/dates";
import {
  buildInsights,
  formatSignedKg,
  goalProgress,
  measurePace,
  movingAverage,
  normalizeWeights,
  rangePaceSummary,
  weeklyRate,
  weightChange,
  type WeightPoint,
} from "@/lib/health/progress";

const START = "2026-11-01";

// One weigh-in per day for `days` days, changing linearly by `perWeek`.
function series(days: number, startKg: number, perWeek: number, from = START): WeightPoint[] {
  return Array.from({ length: days }, (_, i) => ({
    date: addDaysIso(from, i),
    weightKg: Math.round((startKg + (perWeek / 7) * i) * 10) / 10,
  }));
}

describe("basic weight helpers", () => {
  it("dedupes per day keeping the last value and sorts", () => {
    expect(
      normalizeWeights([
        { date: "2026-11-02", weightKg: 80 },
        { date: "2026-11-01", weightKg: 81 },
        { date: "2026-11-02", weightKg: 79.5 },
      ]),
    ).toEqual([
      { date: "2026-11-01", weightKg: 81 },
      { date: "2026-11-02", weightKg: 79.5 },
    ]);
  });

  it("reports signed change and null for a single point", () => {
    expect(weightChange(series(8, 80, -0.5))).toBe(-0.5);
    expect(weightChange([{ date: START, weightKg: 80 }])).toBeNull();
  });

  it("computes weekly rate and refuses a zero-day span", () => {
    expect(weeklyRate({ date: START, weightKg: 80 }, { date: addDaysIso(START, 14), weightKg: 79 })).toBe(-0.5);
    expect(weeklyRate({ date: START, weightKg: 80 }, { date: START, weightKg: 79 })).toBeNull();
  });

  it("averages the trailing 7 calendar days", () => {
    const avg = movingAverage([
      { date: "2026-11-01", weightKg: 80 },
      { date: "2026-11-03", weightKg: 82 },
      { date: "2026-11-10", weightKg: 78 },
    ]);
    expect(avg.map((p) => p.weightKg)).toEqual([80, 81, 78]);
  });

  it("formats signed kilograms", () => {
    expect(formatSignedKg(-0.44)).toBe("−0.4 kg");
    expect(formatSignedKg(1.25)).toBe("+1.3 kg");
    expect(formatSignedKg(0.01)).toBe("0.0 kg");
  });
});

describe("measurePace", () => {
  it("needs two weigh-ins at least three days apart", () => {
    expect(measurePace([{ date: START, weightKg: 80 }])).toBeNull();
    expect(measurePace(series(3, 80, -0.5))).toBeNull(); // span 2 days
    expect(measurePace(series(4, 80, -0.5))).not.toBeNull();
  });

  it("smooths with 7-day means once 14+ days exist", () => {
    const points = series(21, 80, -0.5);
    // A water-weight spike on the last day barely moves the smoothed pace.
    points[points.length - 1] = { ...points[points.length - 1], weightKg: points[points.length - 1].weightKg + 1.5 };
    const pace = measurePace(points)!;
    expect(pace.smoothed).toBe(true);
    expect(pace.kgPerWeek).toBeLessThan(-0.2);
  });
});

describe("goalProgress", () => {
  const lose = { goal: "lose" as const, targetWeightKg: 75, weeklyRateKg: 0.5 };

  it("is empty without weigh-ins", () => {
    expect(goalProgress(lose, [])).toEqual({ kind: "empty" });
  });

  it("holds status back with too little data", () => {
    const result = goalProgress(lose, [
      { date: START, weightKg: 80 },
      { date: addDaysIso(START, 1), weightKg: 79 },
    ]);
    expect(result.kind === "weight" && result.status).toBeNull();
    expect(result.kind === "weight" && result.daysRemaining).toBeNull();
  });

  it("is on track at the planned pace with an ETA", () => {
    const result = goalProgress(lose, series(15, 80, -0.5));
    if (result.kind !== "weight") throw new Error("expected weight");
    expect(result.status).toBe("on_track");
    expect(result.remainingKg).toBeCloseTo(-4, 0);
    expect(result.progressPct).toBeGreaterThan(15);
    expect(result.daysRemaining).toBeGreaterThan(40);
    expect(result.etaDate).not.toBeNull();
  });

  it("is ahead when losing faster and behind when slower", () => {
    const ahead = goalProgress(lose, series(15, 80, -1));
    const behind = goalProgress(lose, series(15, 80, -0.2));
    expect(ahead.kind === "weight" && ahead.status).toBe("ahead");
    expect(behind.kind === "weight" && behind.status).toBe("behind");
  });

  it("shows no ETA when moving away from the goal or flat", () => {
    const away = goalProgress(lose, series(15, 80, 0.5));
    const flat = goalProgress(lose, series(15, 80, 0));
    expect(away.kind === "weight" && away.status).toBe("behind");
    expect(away.kind === "weight" && away.daysRemaining).toBeNull();
    expect(flat.kind === "weight" && flat.daysRemaining).toBeNull();
  });

  it("recognises a reached goal", () => {
    const result = goalProgress(lose, series(15, 76, -1));
    expect(result.kind === "weight" && result.status).toBe("reached");
    expect(result.kind === "weight" && result.progressPct).toBe(100);
  });

  it("handles gain goals", () => {
    const result = goalProgress({ goal: "gain", targetWeightKg: 70, weeklyRateKg: 0.25 }, series(15, 65, 0.25));
    expect(result.kind === "weight" && result.status).toBe("on_track");
    expect(result.kind === "weight" && result.plannedKgPerWeek).toBe(0.25);
  });

  it("uses a band for maintain", () => {
    const steady = goalProgress({ goal: "maintain", targetWeightKg: 78, weeklyRateKg: 0.5 }, series(10, 78, 0.1));
    if (steady.kind !== "weight") throw new Error("expected weight");
    expect(steady.band).toEqual({ min: 77, max: 79 });
    expect(steady.status).toBe("on_track");
    expect(steady.daysRemaining).toBeNull();

    const drifting = goalProgress({ goal: "maintain", targetWeightKg: null, weeklyRateKg: 0.5 }, series(10, 78, 2));
    expect(drifting.kind === "weight" && drifting.status).toBe("off_range");
  });

  it("never divides by zero when start equals target", () => {
    const result = goalProgress({ goal: "lose", targetWeightKg: 80, weeklyRateKg: 0 }, series(5, 80, 0));
    if (result.kind !== "weight") throw new Error("expected weight");
    expect(Number.isFinite(result.progressPct)).toBe(true);
  });

  it("hides target fields without a target", () => {
    const result = goalProgress({ goal: "lose", targetWeightKg: null, weeklyRateKg: 0.5 }, series(15, 80, -0.5));
    expect(result.kind === "weight" && result.remainingKg).toBeNull();
    expect(result.kind === "weight" && result.progressPct).toBeNull();
  });
});

describe("rangePaceSummary", () => {
  it("compares the range rate with the plan", () => {
    expect(rangePaceSummary(series(15, 80, -0.5), { goal: "lose", targetWeightKg: 75, weeklyRateKg: 0.5 })).toMatch(
      /in line with your plan of −0\.5 kg\/week/,
    );
    expect(rangePaceSummary([{ date: START, weightKg: 80 }], { goal: "lose", targetWeightKg: 75, weeklyRateKg: 0.5 })).toBeNull();
  });
});

describe("buildInsights", () => {
  const targets = { calorieTarget: 2150, stepTarget: 10000, waterTargetMl: 2500 };
  const day = (i: number, calories: number, steps: number, waterMl: number, burned = 0) => ({
    date: addDaysIso(START, i),
    calories,
    steps,
    burned,
    waterMl,
  });

  it("needs at least three logged days per metric", () => {
    const insights = buildInsights([day(0, 2000, 9000, 2600), day(1, 0, 0, 0), day(2, 2100, 0, 0)], targets);
    expect(insights.every((insight) => insight.text === null)).toBe(true);
  });

  it("summarises calories, steps and hydration neutrally", () => {
    const insights = buildInsights(
      [day(0, 2000, 8000, 2600), day(1, 2100, 9000, 2000), day(2, 2300, 10000, 3000), day(3, 0, 0, 0)],
      targets,
    );
    const [calories, steps, water] = insights;
    expect(calories.text).toBe("Averaging 2,133 kcal a day over 3 logged days, close to your 2,150 kcal target.");
    expect(steps.text).toBe("Averaging 9,000 steps a day, 90% of your 10,000 target.");
    expect(water.text).toBe("Reached your 2,500 ml water target on 2 of 3 logged days.");
  });

  it("shows net calories as a secondary line, never as the target", () => {
    const withBurn = buildInsights(
      [day(0, 2000, 0, 0, 300), day(1, 2100, 0, 0, 0), day(2, 2300, 0, 0, 450)],
      targets,
    );
    const net = withBurn.find((insight) => insight.key === "net");
    expect(net?.label).toBe("Net calories");
    expect(net?.text).toBe("About 1,883 kcal a day after an estimated 250 kcal burned. Your target still counts what you eat.");
    // The calorie line still compares intake with the target.
    expect(withBurn[0].text).toBe("Averaging 2,133 kcal a day over 3 logged days, close to your 2,150 kcal target.");

    const noBurn = buildInsights([day(0, 2000, 0, 0), day(1, 2100, 0, 0), day(2, 2300, 0, 0)], targets);
    expect(noBurn.find((insight) => insight.key === "net")?.text).toBe(
      "No burn logged on days with meals, so net matches what you ate.",
    );
  });
});
