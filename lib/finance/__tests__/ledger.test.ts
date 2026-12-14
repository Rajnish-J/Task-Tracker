import { describe, expect, it } from "vitest";

import { buildMonthlyLedger, effect, summarise, type MonthAggregate } from "@/lib/finance/ledger";
import type { MonthKey } from "@/lib/finance/month";

const ZERO = { income: 0, expense: 0, transfersIn: 0, transfersOut: 0, adjustments: 0 };

function agg(accountId: string, month: MonthKey, fields: Partial<typeof ZERO>): MonthAggregate {
  return { accountId, month, ...ZERO, ...fields };
}

describe("buildMonthlyLedger", () => {
  it("carries Jan's unspent money into Feb (the spec's 10k / 8k example)", () => {
    const ledger = buildMonthlyLedger({
      aggregates: [
        agg("bank", "2026-01", { income: 10_000_00, expense: 8_000_00 }),
        agg("bank", "2026-02", { income: 10_000_00 }),
      ],
      openings: [{ accountId: "bank", openingBalanceMinor: 0, openingMonth: "2026-01" }],
      from: "2026-01",
      to: "2026-02",
    });
    const feb = summarise(ledger.total[1]);
    expect(feb.carriedForward).toBe(2_000_00);
    expect(feb.available).toBe(12_000_00);
  });
});

describe("effect", () => {
  it("signs each kind for the from- and to-side", () => {
    expect(effect("income", 100, "from")).toBe(100);
    expect(effect("expense", 100, "from")).toBe(-100);
    expect(effect("transfer", 100, "from")).toBe(-100);
    expect(effect("transfer", 100, "to")).toBe(100);
    expect(effect("adjustment", -100, "from")).toBe(-100);
  });
});
