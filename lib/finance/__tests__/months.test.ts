import { describe, expect, it } from "vitest";

import { buildMonthlyLedger } from "@/lib/finance/ledger";
import {
  buildChainRows,
  buildStatement,
  chainHasAdjustments,
  groupChainByYear,
  resolveAccountParam,
  rowMonth,
} from "@/lib/finance/months";
import type { MonthKey } from "@/lib/finance/month";

const A = "a1";

function ledgerOf(
  aggregates: { month: MonthKey; income?: number; expense?: number; adjustments?: number }[],
  from: MonthKey,
  to: MonthKey,
  currentMonth?: MonthKey,
) {
  return buildMonthlyLedger({
    aggregates: aggregates.map((a) => ({
      accountId: A,
      month: a.month,
      income: a.income ?? 0,
      expense: a.expense ?? 0,
      transfersIn: 0,
      transfersOut: 0,
      adjustments: a.adjustments ?? 0,
    })),
    openings: [{ accountId: A, openingBalanceMinor: 100, openingMonth: from }],
    from,
    to,
    currentMonth,
  }).total;
}

describe("buildChainRows", () => {
  const months = ledgerOf(
    [
      { month: "2024-09", income: 1000, expense: 300 },
      { month: "2025-03", income: 500, expense: 100 },
    ],
    "2024-09",
    "2025-04",
  );

  it("lists newest first and collapses consecutive gap months", () => {
    const rows = buildChainRows(months);
    expect(rows.map((row) => row.type)).toEqual(["gap", "month", "gap", "month"]);
    const gap = rows[2];
    expect(gap).toMatchObject({ type: "gap", from: "2024-10", to: "2025-02", months: 5, carried: 800 });
  });

  it("keeps carried forward equal to the previous row's remaining", () => {
    const rows = buildChainRows(months);
    const summaries = rows.flatMap((row) => (row.type === "month" ? [row.summary] : []));
    expect(summaries[0].carriedForward).toBe(summaries[1].remaining);
    expect(summaries[0].carriedForward).toBe(800);
    expect(summaries[1].remaining).toBe(800);
  });

  it("keeps the month in progress as its own row even with no activity", () => {
    const rows = buildChainRows(ledgerOf([{ month: "2026-10", income: 10 }], "2026-10", "2026-11", "2026-11"));
    expect(rows.map((row) => row.type)).toEqual(["month", "month"]);
    expect(rowMonth(rows[0])).toBe("2026-11");
  });
});

describe("groupChainByYear", () => {
  it("groups by the newest month of each row and totals income, spent and net", () => {
    const months = ledgerOf(
      [
        { month: "2024-11", income: 1000, expense: 400 },
        { month: "2025-01", income: 200, expense: 50 },
        { month: "2025-03", income: 300, expense: 100 },
      ],
      "2024-11",
      "2025-03",
    );
    const groups = groupChainByYear(buildChainRows(months));
    expect(groups.map((group) => group.year)).toEqual([2025, 2024]);
    expect(groups[0]).toMatchObject({ incomeMinor: 500, spentMinor: 150, netMinor: 350 });
    expect(groups[1]).toMatchObject({ incomeMinor: 1000, spentMinor: 400, netMinor: 600 });
  });
});

describe("chainHasAdjustments", () => {
  it("is true only when a month has an adjustment", () => {
    const none = buildChainRows(ledgerOf([{ month: "2025-01", income: 1 }], "2025-01", "2025-01"));
    const some = buildChainRows(ledgerOf([{ month: "2025-01", adjustments: -50 }], "2025-01", "2025-01"));
    expect(chainHasAdjustments(none)).toBe(false);
    expect(chainHasAdjustments(some)).toBe(true);
  });
});

describe("resolveAccountParam", () => {
  const accounts = [
    { id: "a1", archived: false },
    { id: "a2", archived: true },
  ];
  it("accepts a live account", () => {
    expect(resolveAccountParam("a1", accounts)).toEqual({ accountId: "a1", fellBack: false });
  });
  it("falls back for unknown or archived accounts", () => {
    expect(resolveAccountParam("zz", accounts)).toEqual({ accountId: null, fellBack: true });
    expect(resolveAccountParam("a2", accounts)).toEqual({ accountId: null, fellBack: true });
  });
  it("means all accounts when absent", () => {
    expect(resolveAccountParam(undefined, accounts)).toEqual({ accountId: null, fellBack: false });
  });
});

describe("buildStatement", () => {
  type Row = import("@/lib/finance/months").StatementSource;
  const base = { categoryId: null, categoryName: null, categoryIcon: null, toAccountId: null };
  // Newest first, as the Transactions page lists them.
  const rows: Row[] = [
    { ...base, id: "5", kind: "expense", amountMinor: 200, occurredOn: "2026-11-20", accountId: "a1", categoryId: "food", categoryName: "Food" },
    { ...base, id: "4", kind: "transfer", amountMinor: 500, occurredOn: "2026-11-20", accountId: "a1", toAccountId: "a2" },
    { ...base, id: "3", kind: "adjustment", amountMinor: -50, occurredOn: "2026-11-10", accountId: "a1" },
    { ...base, id: "2", kind: "expense", amountMinor: 300, occurredOn: "2026-11-05", accountId: "a2", categoryId: "rent", categoryName: "Rent" },
    { ...base, id: "1", kind: "income", amountMinor: 1000, occurredOn: "2026-11-01", accountId: "a1" },
  ];

  it("all accounts: transfers are neutral and the last balance is the closing", () => {
    const s = buildStatement(10_000, rows, null);
    expect(s.closing).toBe(10_000 + 1000 - 300 - 50 - 200);
    expect(s.days[0].items[0].balanceAfter).toBe(s.closing);
    expect(s.days[0].items[1].effectMinor).toBe(0);
    // Walking back from the newest row lands on the opening.
    const oldest = s.days[s.days.length - 1].items[0];
    expect(oldest.balanceAfter - oldest.effectMinor).toBe(10_000);
    expect(s.days.map((d) => d.date)).toEqual(["2026-11-20", "2026-11-10", "2026-11-05", "2026-11-01"]);
    expect(s.adjustments).toHaveLength(1);
    expect(s.adjustmentsMinor).toBe(-50);
  });

  it("one account: a transfer is − on the sending side and + on the receiving side", () => {
    const sender = buildStatement(10_000, rows, "a1");
    expect(sender.transfersOutMinor).toBe(500);
    expect(sender.closing).toBe(10_000 + 1000 - 50 - 500 - 200);
    const receiver = buildStatement(0, rows, "a2");
    expect(receiver.transfersInMinor).toBe(500);
    expect(receiver.closing).toBe(500 - 300 + 0);
  });

  it("ranks categories by spend with shares", () => {
    const s = buildStatement(0, rows, null);
    expect(s.categories.map((c) => [c.name, c.sharePct])).toEqual([
      ["Rent", 60],
      ["Food", 40],
    ]);
  });

  it("an empty month closes where it opened", () => {
    const s = buildStatement(777, [], null);
    expect(s).toMatchObject({ opening: 777, closing: 777, days: [], categories: [] });
  });
});
