import { describe, expect, it } from "vitest";

import { HEALTH_RANGE_DAYS, HEALTH_RANGE_VALUES } from "@/lib/health/constants";
import { daysBetween } from "@/lib/health/dates";
import {
  buildHealthHref,
  healthDateParam,
  parseHealthDate,
  parseHealthRange,
  resolveHealthRange,
  shiftHealthDate,
} from "@/lib/health/range";

describe("parseHealthRange", () => {
  it("accepts every known range and defaults a missing one to today", () => {
    for (const range of HEALTH_RANGE_VALUES) expect(parseHealthRange(range)).toEqual({ range, valid: true });
    expect(parseHealthRange(undefined)).toEqual({ range: "1d", valid: true });
  });

  it("falls back to 1d and flags unknown or repeated values", () => {
    expect(parseHealthRange("90d")).toEqual({ range: "1d", valid: false });
    expect(parseHealthRange(["7d", "3d"])).toEqual({ range: "1d", valid: false });
  });
});

describe("buildHealthHref", () => {
  it("keeps other params and drops the default range", () => {
    const current = new URLSearchParams("range=7d&add=water");
    expect(buildHealthHref("/health", current, { range: "1d" })).toBe("/health?add=water");
    expect(buildHealthHref("/health", current, { range: "30d", add: null })).toBe("/health?range=30d");
  });
});

describe("resolveHealthRange", () => {
  const today = "2026-03-07";

  it("is inclusive of today for every range", () => {
    for (const range of HEALTH_RANGE_VALUES) {
      const resolved = resolveHealthRange(range, today);
      expect(resolved.to).toBe(today);
      expect(resolved.days).toBe(HEALTH_RANGE_DAYS[range]);
      expect(daysBetween(resolved.from, resolved.to)).toBe(resolved.days - 1);
    }
  });

  it("puts a same-length previous window right before the range", () => {
    for (const range of HEALTH_RANGE_VALUES) {
      const { from, days, previous } = resolveHealthRange(range, today);
      expect(daysBetween(previous.to, from)).toBe(1);
      expect(daysBetween(previous.from, previous.to)).toBe(days - 1);
    }
  });

  it("labels the window and its dates", () => {
    expect(resolveHealthRange("1d", today)).toMatchObject({
      from: today,
      label: "Today",
      dates: "Mar 7",
      previous: { from: "2026-03-06", to: "2026-03-06" },
      previousLabel: "yesterday",
    });
    expect(resolveHealthRange("7d", today)).toMatchObject({
      from: "2026-03-01",
      label: "Last 7 days",
      dates: "Mar 1 – Mar 7",
      previous: { from: "2026-02-22", to: "2026-02-28" },
      previousLabel: "the previous 7 days",
    });
  });

  it("adds years when the window crosses a new year", () => {
    expect(resolveHealthRange("5d", "2027-01-02").dates).toBe("Dec 29, 2026 – Jan 2, 2027");
  });

  it("crosses a leap day without a UTC shift", () => {
    expect(resolveHealthRange("3d", "2028-03-01")).toMatchObject({ from: "2028-02-28", to: "2028-03-01" });
  });
});

describe("parseHealthDate (HT-FIX-02)", () => {
  const today = "2026-12-16";

  it("defaults to today and accepts past days", () => {
    expect(parseHealthDate(undefined, today)).toEqual({ date: today, valid: true });
    expect(parseHealthDate("2026-12-13", today)).toEqual({ date: "2026-12-13", valid: true });
  });

  it("flags today, future, malformed and repeated values", () => {
    expect(parseHealthDate(today, today)).toEqual({ date: today, valid: false });
    expect(parseHealthDate("2026-12-17", today)).toEqual({ date: today, valid: false });
    expect(parseHealthDate("2026-02-30", today)).toEqual({ date: today, valid: false });
    expect(parseHealthDate(["2026-12-01", "2026-12-02"], today)).toEqual({ date: today, valid: false });
  });
});

describe("shiftHealthDate and healthDateParam", () => {
  const today = "2026-12-16";

  it("steps a day and never passes today", () => {
    expect(shiftHealthDate("2026-12-14", -1, today)).toBe("2026-12-13");
    expect(shiftHealthDate("2026-12-15", 1, today)).toBe(today);
    expect(shiftHealthDate(today, 1, today)).toBe(today);
    expect(shiftHealthDate("2026-03-01", -1, today)).toBe("2026-02-28");
  });

  it("drops today from the URL", () => {
    expect(healthDateParam(today, today)).toBeNull();
    expect(healthDateParam("2026-12-01", today)).toBe("2026-12-01");
  });
});

describe("buildHealthHref with a date", () => {
  it("keeps a valid date and drops a malformed or repeated one", () => {
    expect(buildHealthHref("/health/water", new URLSearchParams("range=7d"), { date: "2026-12-01" })).toBe(
      "/health/water?range=7d&date=2026-12-01",
    );
    expect(buildHealthHref("/health", new URLSearchParams("date=nope"))).toBe("/health");
    expect(buildHealthHref("/health", new URLSearchParams("date=2026-12-01&date=2026-12-02"))).toBe("/health");
    expect(buildHealthHref("/health", new URLSearchParams("date=2026-12-01"), { date: null })).toBe("/health");
  });
});

describe("resolveHealthRange with an anchor", () => {
  const today = "2026-12-16";

  it("ends the window on the anchor", () => {
    expect(resolveHealthRange("7d", today, "2026-12-01")).toMatchObject({
      from: "2026-11-25",
      to: "2026-12-01",
      label: "7 days to Dec 1",
      previous: { from: "2026-11-18", to: "2026-11-24" },
    });
  });

  it("labels a single past day", () => {
    expect(resolveHealthRange("1d", today, "2026-12-15")).toMatchObject({ label: "Yesterday", previousLabel: "the day before" });
    expect(resolveHealthRange("1d", today, "2026-12-10")).toMatchObject({ label: "Dec 10", dates: "Dec 10" });
    expect(resolveHealthRange("1d", today, "2025-12-10").label).toBe("Dec 10, 2025");
  });

  it("clamps a future anchor to today", () => {
    expect(resolveHealthRange("1d", today, "2026-12-20")).toMatchObject({ to: today, label: "Today" });
  });
});
