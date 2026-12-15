import { describe, expect, it } from "vitest";

import { buildMonthlyLedger } from "@/lib/finance/ledger";
import type { MonthKey } from "@/lib/finance/month";
import {
  buildBalancePoints,
  buildCategoryBreakdown,
  buildCategoryTrend,
  buildMonthComparison,
  type CategoryInfo,
  type CategoryMonthSum,
  buildKpis,
  buildMonthlyPoints,
  isCanonicalRange,
  parseReportRange,
  rangeStart,
  shortMonthLabel,
  resolveReportRange,
  summariseRange,
} from "@/lib/finance/reports";

function ledgerOf(
  aggregates: { month: MonthKey; income?: number; expense?: number; transfersOut?: number; adjustments?: number }[],
  from: MonthKey,
  to: MonthKey,
  openingBalanceMinor = 0,
) {
  return buildMonthlyLedger({
    aggregates: aggregates.map((a) => ({
      accountId: "a1",
      month: a.month,
      income: a.income ?? 0,
      expense: a.expense ?? 0,
      transfersIn: 0,
      transfersOut: a.transfersOut ?? 0,
      adjustments: a.adjustments ?? 0,
    })),
    openings: [{ accountId: "a1", openingBalanceMinor, openingMonth: from }],
    from,
    to,
    currentMonth: to,
  }).total;
}

describe("parseReportRange", () => {
  it("accepts every known range", () => {
    for (const value of ["3m", "6m", "12m", "ytd", "all"] as const) expect(parseReportRange(value)).toBe(value);
  });
  it("canonicalises anything else to 12m", () => {
    expect(parseReportRange(undefined)).toBe("12m");
    expect(parseReportRange("")).toBe("12m");
    expect(parseReportRange("2y")).toBe("12m");
    expect(parseReportRange("3M")).toBe("12m");
    expect(parseReportRange(["6m", "3m"])).toBe("6m");
  });
  it("knows when the raw value is already canonical", () => {
    expect(isCanonicalRange("6m", "6m")).toBe(true);
    expect(isCanonicalRange("bogus", "12m")).toBe(false);
    expect(isCanonicalRange(undefined, "12m")).toBe(true);
    expect(isCanonicalRange(["6m", "3m"], "6m")).toBe(false);
  });
});

describe("resolveReportRange", () => {
  it("counts the current month as one of the N", () => {
    expect(rangeStart("3m", "2026-12")).toBe("2026-10");
    expect(rangeStart("12m", "2026-12")).toBe("2026-01");
    expect(rangeStart("ytd", "2026-12")).toBe("2026-01");
    expect(rangeStart("ytd", "2026-03")).toBe("2026-01");
    expect(rangeStart("all", "2026-12")).toBeNull();
  });
  it("starts at the first month of history when the range reaches further back", () => {
    expect(resolveReportRange("12m", "2026-12", "2026-09")).toEqual({
      from: "2026-09",
      to: "2026-12",
      startsAtHistory: true,
    });
  });
  it("uses the requested start when history is long enough", () => {
    expect(resolveReportRange("6m", "2026-12", "2025-01")).toEqual({
      from: "2026-07",
      to: "2026-12",
      startsAtHistory: false,
    });
  });
  it("starts `all` at history without a note", () => {
    expect(resolveReportRange("all", "2026-12", "2025-05")).toEqual({
      from: "2025-05",
      to: "2026-12",
      startsAtHistory: false,
    });
  });
  it("is null without history", () => {
    expect(resolveReportRange("12m", "2026-12", null)).toBeNull();
  });
});

describe("buildKpis", () => {
  const months = ledgerOf(
    [
      { month: "2026-01", income: 100_000, expense: 40_000 },
      { month: "2026-03", income: 100_000, expense: 90_000, transfersOut: 5_000, adjustments: -1_000 },
    ],
    "2026-01",
    "2026-03",
    10_000,
  );

  it("sums income and spent, leaving out transfers and adjustments", () => {
    const kpis = buildKpis(months);
    expect(kpis.incomeMinor).toBe(200_000);
    expect(kpis.spentMinor).toBe(130_000);
    expect(kpis.netMinor).toBe(70_000);
  });
  it("computes the savings rate, the monthly average over every month, and today's balance", () => {
    const kpis = buildKpis(months);
    expect(kpis.savingsRate).toBeCloseTo(0.35);
    expect(kpis.months).toBe(3);
    expect(kpis.averageMonthlySpendMinor).toBe(43_333);
    // 10,000 + 200,000 − 130,000 − 5,000 − 1,000
    expect(kpis.balanceMinor).toBe(74_000);
  });
  it("equals the sum of the Months page rows", () => {
    const rows = summariseRange(months);
    const kpis = buildKpis(months);
    expect(rows.reduce((sum, r) => sum + r.income, 0)).toBe(kpis.incomeMinor);
    expect(rows.reduce((sum, r) => sum + r.spent, 0)).toBe(kpis.spentMinor);
    expect(rows[rows.length - 1].remaining).toBe(kpis.balanceMinor);
  });
  it("has no savings rate without income", () => {
    const kpis = buildKpis(ledgerOf([{ month: "2026-01", expense: 500 }], "2026-01", "2026-01"));
    expect(kpis.savingsRate).toBeNull();
    expect(kpis.netMinor).toBe(-500);
  });
  it("is all zeroes for no months", () => {
    expect(buildKpis([])).toMatchObject({ incomeMinor: 0, spentMinor: 0, averageMonthlySpendMinor: 0, balanceMinor: 0 });
  });
});

describe("buildMonthlyPoints", () => {
  it("keeps gap months as zero points and shows a deficit as a negative net", () => {
    const points = buildMonthlyPoints(
      ledgerOf(
        [
          { month: "2026-01", income: 1_000, expense: 3_000 },
          { month: "2026-03", income: 2_000, expense: 1_000 },
        ],
        "2026-01",
        "2026-03",
      ),
    );
    expect(points.map((p) => p.month)).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(points[0]).toMatchObject({ net: -2_000, savingsRate: -2, closing: -2_000 });
    expect(points[1]).toMatchObject({ income: 0, spent: 0, net: 0, savingsRate: null, isGap: true, closing: -2_000 });
    expect(points[2]).toMatchObject({ net: 1_000, savingsRate: 0.5, closing: -1_000 });
  });
});

describe("shortMonthLabel", () => {
  it("is the month name with a two-digit year", () => {
    expect(shortMonthLabel("2026-02")).toBe("Feb 26");
    expect(shortMonthLabel("2025-12")).toBe("Dec 25");
  });
});

describe("buildBalancePoints", () => {
  const total = ledgerOf(
    [
      { month: "2026-01", income: 5_000, expense: 7_000 },
      { month: "2026-03", income: 1_000, adjustments: -500 },
    ],
    "2026-01",
    "2026-03",
    1_000,
  );

  it("gives the closing per month, ending at today's balance", () => {
    const { points } = buildBalancePoints(total, { a1: total }, [{ id: "a1", name: "Cash" }], []);
    expect(points.map((p) => p.total)).toEqual([-1_000, -1_000, -500]);
    expect(points[points.length - 1].total).toBe(buildKpis(total).balanceMinor);
  });
  it("adds a series per account and keeps the account's own closings", () => {
    const { points, series } = buildBalancePoints(total, { a1: total }, [{ id: "a1", name: "Cash" }], []);
    expect(series).toEqual([{ key: "acc0", accountId: "a1", name: "Cash" }]);
    expect(points[0].acc0).toBe(-1_000);
  });
  it("attaches adjustments to their month", () => {
    const adjustments = [{ accountId: "a1", occurredOn: "2026-03-14", amountMinor: -500 }];
    const { points } = buildBalancePoints(total, { a1: total }, [{ id: "a1", name: "Cash" }], adjustments);
    expect(points[0].adjustments).toEqual([]);
    expect(points[2].adjustments).toEqual(adjustments);
  });
});

describe("category breakdown and trend", () => {
  const info = (id: string, name: string, extra: Partial<CategoryInfo> = {}): CategoryInfo => ({
    id,
    kind: "expense",
    parentId: null,
    name,
    icon: null,
    archived: false,
    ...extra,
  });
  const categories: CategoryInfo[] = [
    info("food", "Food"),
    info("eat-out", "Eating out", { parentId: "food" }),
    info("rent", "Rent"),
    info("old", "Old hobby", { archived: true }),
    info("salary", "Salary", { kind: "income" }),
  ];
  const sum = (
    month: MonthKey,
    categoryId: string | null,
    amountMinor: number,
    subcategoryId: string | null = null,
    kind: "income" | "expense" = "expense",
  ): CategoryMonthSum => ({ month, kind, categoryId, subcategoryId, amountMinor });
  const sums = [
    sum("2026-01", "food", 300, "eat-out"),
    sum("2026-01", "food", 100),
    sum("2026-02", "food", 200, "eat-out"),
    sum("2026-01", "rent", 1_000),
    sum("2026-02", "rent", 1_000),
    sum("2026-02", "old", 50),
    sum("2026-02", null, 25),
    sum("2026-01", "salary", 5_000, null, "income"),
  ];
  const months: MonthKey[] = ["2026-01", "2026-02", "2026-03"];

  it("adds the rows up to the total spent, income left out", () => {
    const breakdown = buildCategoryBreakdown(sums, categories, "expense");
    expect(breakdown.totalMinor).toBe(2_675);
    expect(breakdown.rows.reduce((total, row) => total + row.totalMinor, 0)).toBe(2_675);
    expect(breakdown.rows.map((row) => row.name)).toEqual(["Rent", "Food", "Old hobby", "Uncategorised"]);
    expect(breakdown.rows[0].share).toBeCloseTo(2_000 / 2_675);
  });
  it("lists subcategories, and the part with none", () => {
    const food = buildCategoryBreakdown(sums, categories, "expense").rows.find((row) => row.name === "Food");
    expect(food?.totalMinor).toBe(600);
    expect(food?.children).toEqual([
      { id: "eat-out", name: "Eating out", archived: false, totalMinor: 500 },
      { id: null, name: "No subcategory", archived: false, totalMinor: 100 },
    ]);
  });
  it("keeps archived categories, flagged", () => {
    const rows = buildCategoryBreakdown(sums, categories, "expense").rows;
    expect(rows.find((row) => row.name === "Old hobby")?.archived).toBe(true);
  });
  it("folds everything past the top N into Other categories without losing money", () => {
    const breakdown = buildCategoryBreakdown(sums, categories, "expense", 2);
    expect(breakdown.rows.map((row) => row.name)).toEqual(["Rent", "Food", "Other categories"]);
    expect(breakdown.rows[2]).toMatchObject({ totalMinor: 75, otherCount: 2 });
    expect(breakdown.rows.reduce((total, row) => total + row.totalMinor, 0)).toBe(2_675);
  });
  it("breaks income down on its own", () => {
    const breakdown = buildCategoryBreakdown(sums, categories, "income");
    expect(breakdown.rows).toHaveLength(1);
    expect(breakdown.rows[0]).toMatchObject({ name: "Salary", totalMinor: 5_000, share: 1 });
  });
  it("is empty without data", () => {
    expect(buildCategoryBreakdown([], categories, "expense")).toEqual({ totalMinor: 0, rows: [] });
  });
  it("trends the top categories per month, every month present, parts adding to the month", () => {
    const trend = buildCategoryTrend(sums, categories, "expense", months, 2);
    expect(trend.series.map((s) => s.name)).toEqual(["Rent", "Food"]);
    expect(trend.points.map((p) => p.month)).toEqual(months);
    expect(trend.points[0]).toMatchObject({ cat0: 1_000, cat1: 400, other: 0, total: 1_400 });
    expect(trend.points[1]).toMatchObject({ cat0: 1_000, cat1: 200, other: 75, total: 1_275 });
    expect(trend.points[2]).toMatchObject({ cat0: 0, cat1: 0, other: 0, total: 0 });
  });
});

describe("buildMonthComparison", () => {
  const categories: CategoryInfo[] = [
    { id: "food", kind: "expense", parentId: null, name: "Food", icon: null, archived: false },
    { id: "fun", kind: "expense", parentId: null, name: "Fun", icon: null, archived: false },
    { id: "new", kind: "expense", parentId: null, name: "Gadgets", icon: null, archived: false },
  ];
  const sum = (month: MonthKey, categoryId: string, amountMinor: number): CategoryMonthSum => ({
    month,
    kind: "expense",
    categoryId,
    subcategoryId: null,
    amountMinor,
  });
  const months: MonthKey[] = ["2026-10", "2026-11", "2026-12"];
  const sums = [
    sum("2026-10", "food", 1_000),
    sum("2026-11", "food", 1_000),
    sum("2026-12", "food", 1_500),
    sum("2026-10", "fun", 600),
    sum("2026-12", "new", 400),
  ];

  it("compares the current month with the average of the earlier ones", () => {
    const comparison = buildMonthComparison(sums, categories, months);
    expect(comparison?.month).toBe("2026-12");
    expect(comparison?.baselineMonths).toBe(2);
    const food = comparison?.rows.find((r) => r.name === "Food");
    expect(food).toMatchObject({ currentMinor: 1_500, averageMinor: 1_000, deltaPct: 0.5 });
    const fun = comparison?.rows.find((r) => r.name === "Fun");
    expect(fun).toMatchObject({ currentMinor: 0, averageMinor: 300, deltaPct: -1 });
  });
  it("has no percentage for a category with no history", () => {
    const row = buildMonthComparison(sums, categories, months)?.rows.find((r) => r.name === "Gadgets");
    expect(row).toMatchObject({ currentMinor: 400, averageMinor: 0, deltaPct: null });
  });
  it("is hidden with fewer than 2 months", () => {
    expect(buildMonthComparison(sums, categories, ["2026-12"])).toBeNull();
    expect(buildMonthComparison([], categories, [])).toBeNull();
  });
});
