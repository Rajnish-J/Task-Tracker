import { describe, expect, it } from "vitest";

import { adjacentMonths, buildAccountStrip, overviewMonthState, spendProgress } from "@/lib/finance/overview";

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

describe("buildAccountStrip", () => {
  const account = (id: string, archived = false) => ({
    id,
    name: id,
    icon: null,
    type: "bank",
    archivedAt: archived ? new Date("2026-01-01") : null,
  });

  it("shows each account's closing and net change, and totals every closing", () => {
    const strip = buildAccountStrip([account("bank"), account("cash")], {
      bank: { carriedForward: 1_000_00, remaining: 3_000_00 },
      cash: { carriedForward: 1_000_00, remaining: 1_500_00 },
    });
    expect(strip.items.map((item) => [item.id, item.balance, item.netChange])).toEqual([
      ["bank", 3_000_00, 2_000_00],
      ["cash", 1_500_00, 500_00],
    ]);
    expect(strip.total).toBe(4_500_00);
  });

  it("hides archived accounts at zero and mutes archived ones that hold money", () => {
    const strip = buildAccountStrip([account("bank"), account("old", true), account("closed", true)], {
      bank: { carriedForward: 0, remaining: 100_00 },
      old: { carriedForward: 50_00, remaining: 50_00 },
      closed: { carriedForward: 0, remaining: 0 },
    });
    expect(strip.items.map((item) => [item.id, item.archived])).toEqual([
      ["bank", false],
      ["old", true],
    ]);
    expect(strip.total).toBe(150_00);
  });

  it("counts a missing ledger row as zero", () => {
    const strip = buildAccountStrip([account("new")], {});
    expect(strip.items[0]).toMatchObject({ balance: 0, netChange: 0 });
    expect(strip.total).toBe(0);
  });
});
