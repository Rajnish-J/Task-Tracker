import { describe, expect, it } from "vitest";

import { effect } from "@/lib/finance/ledger";
import { aggregateByMonth, sumEffects } from "@/lib/finance/ledger-queries";

// The app-side totals that replaced the SQL SUMs (AND-SEC-03).
const rows = [
  { accountId: "bank", toAccountId: null, kind: "income", occurredOn: "2026-01-05", amountMinor: 1000 },
  { accountId: "bank", toAccountId: null, kind: "expense", occurredOn: "2026-01-09", amountMinor: 250 },
  { accountId: "bank", toAccountId: "cash", kind: "transfer", occurredOn: "2026-01-10", amountMinor: 400 },
  { accountId: "cash", toAccountId: null, kind: "adjustment", occurredOn: "2026-02-01", amountMinor: -30 },
  { accountId: "bank", toAccountId: null, kind: "expense", occurredOn: "2026-02-02", amountMinor: 70 },
];

describe("aggregateByMonth", () => {
  it("groups by account and month and counts both sides of a transfer", () => {
    const got = aggregateByMonth(rows);
    const find = (accountId: string, month: string) => got.find((r) => r.accountId === accountId && r.month === month);
    expect(find("bank", "2026-01")).toMatchObject({ income: 1000, expense: 250, transfersOut: 400, transfersIn: 0 });
    expect(find("cash", "2026-01")).toMatchObject({ transfersIn: 400, transfersOut: 0 });
    expect(find("cash", "2026-02")).toMatchObject({ adjustments: -30 });
    expect(find("bank", "2026-02")).toMatchObject({ expense: 70 });
  });

  it("honours the account filter on each side", () => {
    const got = aggregateByMonth(rows, ["cash"]);
    expect(got.every((r) => r.accountId === "cash")).toBe(true);
    expect(got.find((r) => r.month === "2026-01")).toMatchObject({ transfersIn: 400, income: 0 });
  });
});

describe("sumEffects", () => {
  it("matches the signed per-row effect of effect()", () => {
    const totals = sumEffects(rows);
    let bank = 0;
    let cash = 0;
    for (const r of rows) {
      if (r.accountId === "bank") bank += effect(r.kind as never, r.amountMinor, "from");
      if (r.accountId === "cash") cash += effect(r.kind as never, r.amountMinor, "from");
      if (r.toAccountId === "cash") cash += effect(r.kind as never, r.amountMinor, "to");
    }
    expect(totals).toEqual({ bank, cash });
    expect(totals.bank).toBe(1000 - 250 - 400 - 70);
    expect(totals.cash).toBe(400 - 30);
  });

  it("leaves out accounts that are not asked for", () => {
    expect(sumEffects(rows, ["cash"])).toEqual({ cash: 370 });
  });
});
