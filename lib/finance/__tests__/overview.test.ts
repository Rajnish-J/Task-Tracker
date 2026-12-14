import { describe, expect, it } from "vitest";

import { adjacentMonths, overviewMonthState, spendProgress } from "@/lib/finance/overview";

describe("spendProgress", () => {
  it("is spent over available, in percent", () => {
    // The spec example: ₹12,000 available, ₹7,500 spent.
    expect(spendProgress({ available: 12_000_00, spent: 7_500_00 })).toEqual({ pct: 62.5, overspentBy: 0 });
  });

  it("reports how much was overspent", () => {
    expect(spendProgress({ available: 10_000_00, spent: 12_500_00 })).toEqual({ pct: 125, overspentBy: 2_500_00 });
  });

  it("counts every rupee spent as overspent when nothing was available", () => {
    expect(spendProgress({ available: -500_00, spent: 1_000_00 })).toEqual({ pct: null, overspentBy: 1_000_00 });
    expect(spendProgress({ available: 0, spent: 0 })).toEqual({ pct: 0, overspentBy: 0 });
  });
});

describe("overviewMonthState", () => {
  it("is empty without history", () => {
    expect(overviewMonthState("2026-11", null)).toBe("empty");
  });

  it("flags months before the start of history", () => {
    expect(overviewMonthState("2026-09", "2026-10")).toBe("before-start");
    expect(overviewMonthState("2026-10", "2026-10")).toBe("ok");
    expect(overviewMonthState("2026-12", "2026-10")).toBe("ok");
  });
});

describe("adjacentMonths", () => {
  it("crosses year boundaries", () => {
    expect(adjacentMonths("2026-01")).toEqual({ previous: "2025-12", next: "2026-02" });
    expect(adjacentMonths("2026-12")).toEqual({ previous: "2026-11", next: "2027-01" });
  });
});
