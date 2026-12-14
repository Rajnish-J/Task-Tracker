import { describe, expect, it } from "vitest";

import { HEALTH_RANGE_VALUES } from "@/lib/health/constants";
import {
  buildDashboardData,
  dashboardDelta,
  dashboardLoadFrom,
  formatCompactTick,
  formatLitreTick,
  isEmptySeries,
  DASHBOARD_SUM_KEYS,
  type DashboardActivityDay,
  type DashboardFoodDay,
  type DashboardProfile,
  type DashboardRows,
} from "@/lib/health/dashboard";
import { addDaysIso, eachDayIso } from "@/lib/health/dates";
import { zeroNutrients } from "@/lib/health/nutrients";
import { resolveHealthRange } from "@/lib/health/range";

const TODAY = "2026-03-30";

const profile: DashboardProfile = {
  sex: "female",
  dateOfBirth: "1996-05-01",
  targetWeightKg: 60,
  calorieTarget: 2000,
  proteinTargetG: 100,
  carbTargetG: 250,
  fatTargetG: 65,
  fiberTargetG: 30,
  sugarLimitG: 50,
  waterTargetMl: 2500,
  stepTarget: 9000,
};

const emptyRows: DashboardRows = { food: [], water: [], activity: [], weighIns: [], weightBefore: null };

function food(date: string, calories: number, extra: Partial<DashboardFoodDay> = {}): DashboardFoodDay {
  return { ...zeroNutrients(), date, calories, proteinG: calories / 20, carbsG: calories / 8, ...extra };
}

function activity(date: string, steps: number, minutes = 0, burned = 0): DashboardActivityDay {
  return { date, steps, activeMinutes: minutes, burned, workouts: minutes > 0 ? 1 : 0 };
}

// 60 days of data ending today: day i (0 = today) has 1000 + i kcal, i × 100
// ml water and 5000 + i steps, and a 30-minute workout every third day.
function seededRows(): DashboardRows {
  const dates = eachDayIso(addDaysIso(TODAY, -59), TODAY);
  return {
    food: dates.map((date, index) => food(date, 1000 + (59 - index), { calciumMg: 1000, sodiumMg: 3000 })),
    water: dates.map((date, index) => ({ date, waterMl: (59 - index) * 100 })),
    activity: dates.map((date, index) => activity(date, 5000 + (59 - index), (59 - index) % 3 === 0 ? 30 : 0, (59 - index) % 3 === 0 ? 200 : 0)),
    weighIns: [],
    weightBefore: null,
  };
}

describe("buildDashboardData", () => {
  it("zero-fills every day of the range for an empty account", () => {
    for (const range of HEALTH_RANGE_VALUES) {
      const resolved = resolveHealthRange(range, TODAY);
      const data = buildDashboardData(emptyRows, resolved, profile);
      expect(data.days.map((day) => day.date)).toEqual(eachDayIso(resolved.from, resolved.to));
      for (const key of DASHBOARD_SUM_KEYS) {
        expect(data.totals[key]).toBe(0);
        expect(data.averages[key]).toBe(0);
        expect(data.previousTotals[key]).toBe(0);
      }
      expect(data.latestWeight).toBeNull();
      expect(data.weightChangeKg).toBeNull();
      expect(data.hasLogs).toBe(false);
      expect(data.micros.met).toBe(0);
    }
  });

  it("totals equal the sum of the daily buckets for every range", () => {
    const rows = seededRows();
    for (const range of HEALTH_RANGE_VALUES) {
      const data = buildDashboardData(rows, resolveHealthRange(range, TODAY), profile);
      for (const key of DASHBOARD_SUM_KEYS) {
        const sum = data.days.reduce((total, day) => total + day[key], 0);
        expect(data.totals[key]).toBeCloseTo(sum, 6);
        expect(data.averages[key]).toBeCloseTo(sum / data.days.length, 6);
      }
      expect(data.hasLogs).toBe(true);
    }
  });

  it("compares against the same-length window just before the range", () => {
    const rows = seededRows();
    for (const range of HEALTH_RANGE_VALUES) {
      const resolved = resolveHealthRange(range, TODAY);
      const data = buildDashboardData(rows, resolved, profile);
      const n = resolved.days;
      // Today is i = 0, so the range covers i = 0…n−1 and the previous window
      // i = n…2n−1.
      const sumKcal = (start: number) => Array.from({ length: n }, (_, k) => 1000 + start + k).reduce((a, b) => a + b, 0);
      expect(data.totals.calories).toBe(sumKcal(0));
      expect(data.previousTotals.calories).toBe(sumKcal(n));
      const delta = dashboardDelta(data, "calories");
      expect(delta.change).toBe(sumKcal(0) - sumKcal(n));
      expect(delta.pct).toBeCloseTo(((sumKcal(0) - sumKcal(n)) / sumKcal(n)) * 100, 6);
    }
  });

  it("reports no percentage when the previous window is empty", () => {
    const resolved = resolveHealthRange("1d", TODAY);
    const data = buildDashboardData({ ...emptyRows, water: [{ date: TODAY, waterMl: 500 }] }, resolved, profile);
    expect(dashboardDelta(data, "waterMl")).toEqual({ change: 500, pct: null });
  });

  it("ignores rows outside the range and the previous window", () => {
    const resolved = resolveHealthRange("1d", TODAY);
    const data = buildDashboardData(
      { ...emptyRows, food: [food(addDaysIso(TODAY, -5), 900)], water: [{ date: addDaysIso(TODAY, 1), waterMl: 1 }] },
      resolved,
      profile,
    );
    expect(data.totals.calories).toBe(0);
    expect(data.previousTotals.calories).toBe(0);
    expect(data.totals.waterMl).toBe(0);
  });

  it("uses the latest weigh-in for weight, never a sum", () => {
    const resolved = resolveHealthRange("7d", TODAY);
    const data = buildDashboardData(
      {
        ...emptyRows,
        weighIns: [
          { date: addDaysIso(TODAY, -4), weightKg: 71.2 },
          { date: addDaysIso(TODAY, -1), weightKg: 70.4 },
        ],
        weightBefore: { date: addDaysIso(TODAY, -20), weightKg: 72 },
      },
      resolved,
      profile,
    );
    expect(data.latestWeight).toEqual({ date: addDaysIso(TODAY, -1), weightKg: 70.4 });
    expect(data.weightChangeKg).toBeCloseTo(-1.6, 6);
    expect(data.days.find((day) => day.date === addDaysIso(TODAY, -4))?.weightKg).toBe(71.2);
    expect(data.days.at(-1)?.weightKg).toBeNull();
    expect(data.hasLogs).toBe(true);
    expect(data.targets.weightKg).toBe(60);
  });

  it("falls back to the last weigh-in before the range with no change", () => {
    const resolved = resolveHealthRange("3d", TODAY);
    const before = { date: addDaysIso(TODAY, -10), weightKg: 68 };
    const data = buildDashboardData({ ...emptyRows, weightBefore: before }, resolved, profile);
    expect(data.latestWeight).toEqual(before);
    expect(data.weightChangeKg).toBeNull();
    expect(data.hasLogs).toBe(false);
  });

  it("measures the change from the range's first weigh-in without an earlier one", () => {
    const resolved = resolveHealthRange("30d", TODAY);
    const data = buildDashboardData(
      {
        ...emptyRows,
        weighIns: [
          { date: addDaysIso(TODAY, -20), weightKg: 80 },
          { date: TODAY, weightKg: 79.5 },
        ],
      },
      resolved,
      profile,
    );
    expect(data.weightChangeKg).toBeCloseTo(-0.5, 6);
  });

  it("rates micronutrients on the daily average, not the range total", () => {
    const rows = seededRows();
    const data = buildDashboardData(rows, resolveHealthRange("30d", TODAY), profile);
    const calcium = data.micros.rows.find((row) => row.key === "calciumMg");
    const sodium = data.micros.rows.find((row) => row.key === "sodiumMg");
    expect(calcium).toMatchObject({ total: 30000, dailyAverage: 1000, rda: 1000, status: "on_track" });
    expect(sodium?.status).toBe("high");
    expect(data.micros.total).toBe(11);
    expect(data.micros.met).toBe(1);
  });

  it("counts workout minutes over the last 7 days for the weekly goal", () => {
    const rows = seededRows();
    // Every third day from today: today, −3 and −6 fall within the week.
    for (const range of HEALTH_RANGE_VALUES) {
      expect(buildDashboardData(rows, resolveHealthRange(range, TODAY), profile).weekActiveMinutes).toBe(90);
    }
    expect(buildDashboardData(rows, resolveHealthRange("1d", TODAY), profile).targets.weeklyActiveMinutes).toBe(150);
  });

  it("reads targets from the profile and defaults without one", () => {
    const resolved = resolveHealthRange("1d", TODAY);
    const own = buildDashboardData(emptyRows, resolved, profile).targets;
    expect(own.calories).toMatchObject({ value: 2000, source: "profile" });
    expect(own.sugar).toMatchObject({ value: 50, kind: "limit" });
    expect(own.water).toMatchObject({ value: 2500, source: "profile" });
    expect(own.steps).toMatchObject({ value: 9000, source: "profile" });

    const none = buildDashboardData(emptyRows, resolved, null).targets;
    expect(none.calories).toBeNull();
    expect(none.protein?.source).toBe("default");
    expect(none.water.source).toBe("default");
    expect(none.weightKg).toBeNull();
  });
});

describe("dashboardLoadFrom", () => {
  it("covers the previous window and at least a week", () => {
    expect(dashboardLoadFrom(resolveHealthRange("1d", TODAY))).toBe(addDaysIso(TODAY, -6));
    expect(dashboardLoadFrom(resolveHealthRange("7d", TODAY))).toBe(addDaysIso(TODAY, -13));
    expect(dashboardLoadFrom(resolveHealthRange("30d", TODAY))).toBe(addDaysIso(TODAY, -59));
  });
});

describe("chart helpers", () => {
  it("formats compact and litre ticks", () => {
    expect(formatCompactTick(0)).toBe("0");
    expect(formatCompactTick(950)).toBe("950");
    expect(formatCompactTick(500)).toBe("500");
    expect(formatCompactTick(1200)).toBe("1.2k");
    expect(formatCompactTick(12000)).toBe("12k");
    expect(formatLitreTick(500)).toBe("0.5 L");
    expect(formatLitreTick(2500)).toBe("2.5 L");
  });

  it("detects a range with nothing to draw", () => {
    const resolved = resolveHealthRange("7d", TODAY);
    const empty = buildDashboardData(emptyRows, resolved, profile);
    expect(isEmptySeries(empty.days, ["calories"])).toBe(true);
    const some = buildDashboardData({ ...emptyRows, water: [{ date: TODAY, waterMl: 250 }] }, resolved, profile);
    expect(isEmptySeries(some.days, ["waterMl"])).toBe(false);
    expect(isEmptySeries(some.days, ["protein", "carbs", "fat"])).toBe(true);
  });
});
