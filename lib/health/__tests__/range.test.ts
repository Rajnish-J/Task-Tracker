import { describe, expect, it } from "vitest";

import { HEALTH_RANGE_DAYS, HEALTH_RANGE_VALUES } from "@/lib/health/constants";
import { daysBetween } from "@/lib/health/dates";
import { buildHealthHref, parseHealthRange, resolveHealthRange } from "@/lib/health/range";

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
