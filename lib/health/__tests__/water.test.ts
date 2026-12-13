import { describe, expect, it } from "vitest";

import {
  dailyCapCheck,
  formatMl,
  isDuplicateWaterAdd,
  summarizeWater,
  WATER_DAILY_CAP_MESSAGE,
  waterRatio,
  waterTarget,
  type WaterEntryRow,
} from "@/lib/health/water";

let seq = 0;
function drink(logDate: string, amountMl: number, loggedAt: string, id = `w${++seq}`): WaterEntryRow {
  return { id, logDate, amountMl, loggedAt, createdAt: loggedAt };
}

describe("dailyCapCheck", () => {
  it("allows up to 10,000 ml without a warning", () => {
    expect(dailyCapCheck(9500, 500)).toEqual({ ok: true, totalMl: 10000, warning: false });
  });

  it("warns above 10,000 ml but still allows it", () => {
    expect(dailyCapCheck(10000, 1)).toEqual({ ok: true, totalMl: 10001, warning: true });
    expect(dailyCapCheck(14000, 1000)).toEqual({ ok: true, totalMl: 15000, warning: true });
  });

  it("rejects a day above 15,000 ml", () => {
    expect(dailyCapCheck(15000, 1)).toEqual({ ok: false, totalMl: 15001, message: WATER_DAILY_CAP_MESSAGE });
    expect(dailyCapCheck(0, 15001).ok).toBe(false);
  });
});

describe("waterTarget", () => {
  it("uses the profile target", () => {
    expect(waterTarget({ waterTargetMl: 2500 })).toEqual({ value: 2500, kind: "target", source: "profile" });
  });

  it("falls back to 3,000 ml marked as the default", () => {
    expect(waterTarget(null)).toEqual({ value: 3000, kind: "target", source: "default" });
    expect(waterTarget({ waterTargetMl: null })).toMatchObject({ value: 3000, source: "default" });
  });

  it("reports the uncapped ratio", () => {
    expect(waterRatio(3360, 3000)).toBeCloseTo(1.12);
    expect(waterRatio(500, 0)).toBe(0);
  });
});

describe("summarizeWater", () => {
  const rows = [
    drink("2026-12-12", 500, "2026-12-12T09:00:00.000Z", "b"),
    drink("2026-12-12", 250, "2026-12-12T09:00:00.000Z", "a"),
    drink("2026-12-12", 1000, "2026-12-12T07:30:00.000Z"),
    // Logged late at night UTC but dated the 10th: grouped by logDate.
    drink("2026-12-10", 3000, "2026-12-11T02:00:00.000Z"),
    // Outside the range.
    drink("2026-12-01", 750, "2026-12-01T08:00:00.000Z"),
  ];

  it("zero-fills every day and groups by calendar date", () => {
    const summary = summarizeWater(rows, "2026-12-10", "2026-12-12", 3000);
    expect(summary.series).toEqual([
      { date: "2026-12-10", value: 3000 },
      { date: "2026-12-11", value: 0 },
      { date: "2026-12-12", value: 1750 },
    ]);
    expect(summary.totalMl).toBe(4750);
    expect(summary.averageMl).toBeCloseTo(4750 / 3);
    expect(summary.days).toBe(3);
    expect(summary.daysLogged).toBe(2);
  });

  it("orders days newest first and drinks by loggedAt, then id", () => {
    const { groups } = summarizeWater(rows, "2026-12-10", "2026-12-12", 3000);
    expect(groups.map((group) => group.date)).toEqual(["2026-12-12", "2026-12-10"]);
    expect(groups[0].entries.map((entry) => entry.amountMl)).toEqual([1000, 250, 500]);
    expect(groups[0].totalMl).toBe(1750);
  });

  it("builds a history row for every day with % of goal", () => {
    const { history } = summarizeWater(rows, "2026-12-10", "2026-12-12", 3000);
    expect(history).toEqual([
      { date: "2026-12-12", totalMl: 1750, entryCount: 3, pct: 58, goalMet: false },
      { date: "2026-12-11", totalMl: 0, entryCount: 0, pct: 0, goalMet: false },
      { date: "2026-12-10", totalMl: 3000, entryCount: 1, pct: 100, goalMet: true },
    ]);
  });

  it("handles a range with no drinks", () => {
    const summary = summarizeWater([], "2026-12-12", "2026-12-12", 3000);
    expect(summary).toMatchObject({ totalMl: 0, averageMl: 0, days: 1, daysLogged: 0, groups: [] });
    expect(summary.series).toEqual([{ date: "2026-12-12", value: 0 }]);
  });
});

describe("formatMl", () => {
  it("formats ml and, optionally, litres", () => {
    expect(formatMl(1250)).toBe("1,250 ml");
    expect(formatMl(1250, { litres: true })).toBe("1.25 L");
    expect(formatMl(750, { litres: true })).toBe("750 ml");
  });
});

describe("isDuplicateWaterAdd", () => {
  const first = new Date("2026-12-13T08:00:00.000Z");
  const after = (ms: number) => new Date(first.getTime() + ms);

  it("treats a repeat within 1.5 s as the same tap", () => {
    expect(isDuplicateWaterAdd(first, after(0))).toBe(true);
    expect(isDuplicateWaterAdd(first, after(400))).toBe(true);
    expect(isDuplicateWaterAdd(first, after(1500))).toBe(true);
  });

  it("treats a later add as a new drink", () => {
    expect(isDuplicateWaterAdd(first, after(1501))).toBe(false);
    expect(isDuplicateWaterAdd(first, after(60_000))).toBe(false);
  });

  it("ignores a row from the future (clock skew)", () => {
    expect(isDuplicateWaterAdd(first, after(-1))).toBe(false);
  });
});
