import { describe, expect, it } from "vitest";

import { explainCarryForward, type CarryForwardAccount } from "@/lib/finance/carry-forward";
import { buildMonthlyLedger } from "@/lib/finance/ledger";

const accounts: CarryForwardAccount[] = [
  { id: "a1", name: "Cash", archived: false, openingMonth: "2026-09", openingDate: "2026-09-01", openingBalanceMinor: 10_000 },
  { id: "a2", name: "Bank", archived: false, openingMonth: "2026-10", openingDate: "2026-10-15", openingBalanceMinor: 5_000 },
];

const ledger = buildMonthlyLedger({
  aggregates: [
    { accountId: "a1", month: "2026-09", income: 3_000, expense: 1_000, transfersIn: 0, transfersOut: 0, adjustments: 0 },
    { accountId: "a1", month: "2026-10", income: 2_000, expense: 500, transfersIn: 0, transfersOut: 0, adjustments: -200 },
    { accountId: "a2", month: "2026-10", income: 0, expense: 100, transfersIn: 0, transfersOut: 0, adjustments: 0 },
  ],
  openings: accounts.map((a) => ({ accountId: a.id, openingBalanceMinor: a.openingBalanceMinor, openingMonth: a.openingMonth })),
  from: "2026-09",
  to: "2026-11",
});

const openingsOf = (index: number) =>
  Object.fromEntries(Object.entries(ledger.byAccount).map(([id, months]) => [id, months[index].opening]));

describe("explainCarryForward", () => {
  it("adds up: previous closing + opening balances starting this month = carried", () => {
    const e = explainCarryForward({
      month: "2026-11",
      previous: ledger.total[1],
      current: ledger.total[2],
      accountOpenings: openingsOf(2),
      accounts,
      adjustments: [{ date: "2026-10-20", amountMinor: -200, accountName: "Cash" }],
    });
    expect(e.startingTotalMinor).toBe(0);
    expect(e.carriedMinor).toBe(e.previous!.closingMinor + e.startingTotalMinor);
    const p = e.previous!;
    expect(p.openingMinor + p.incomeMinor - p.spentMinor + p.transfersNetMinor + p.adjustmentsMinor).toBe(p.closingMinor);
    expect(e.accounts.reduce((sum, a) => sum + a.carriedMinor, 0)).toBe(e.carriedMinor);
  });

  it("an opening balance that starts in the month is explained separately", () => {
    const e = explainCarryForward({
      month: "2026-10",
      previous: ledger.total[0],
      current: ledger.total[1],
      accountOpenings: openingsOf(1),
      accounts,
      adjustments: [],
    });
    expect(e.startingBalances).toEqual([{ accountName: "Bank", amountMinor: 5_000, date: "2026-10-15" }]);
    expect(e.carriedMinor).toBe(e.previous!.closingMinor + 5_000);
    expect(e.accounts.reduce((sum, a) => sum + a.carriedMinor, 0)).toBe(e.carriedMinor);
  });

  it("the first month has no previous and lists the opening balance", () => {
    const e = explainCarryForward({
      month: "2026-09",
      previous: null,
      current: ledger.total[0],
      accountOpenings: openingsOf(0),
      accounts,
      adjustments: [],
    });
    expect(e.previous).toBeNull();
    expect(e.startingBalances).toEqual([{ accountName: "Cash", amountMinor: 10_000, date: "2026-09-01" }]);
    expect(e.carriedMinor).toBe(e.startingTotalMinor);
  });
});
