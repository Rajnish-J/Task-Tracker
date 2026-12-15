import { describe, expect, it } from "vitest";

import type { TransactionKind } from "@/lib/finance/constants";
import {
  buildMonthlyLedger,
  clampLedgerRange,
  closingOf,
  effect,
  ledgerStart,
  monthRange,
  summarise,
  type AccountOpening,
  type Ledger,
  type MonthAggregate,
} from "@/lib/finance/ledger";
import { addMonths, monthBounds, type MonthKey } from "@/lib/finance/month";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import { isPostableDifference, reconcileDifference } from "@/lib/finance/reconcile";

// Fixed dates only: nothing here reads new Date().

type Txn = {
  kind: TransactionKind;
  accountId: string;
  toAccountId?: string;
  amount: number;
  on: string;
};

// The SQL layer's job, done in memory: per-account, per-month sums of
// transactions (both sides of a transfer).
function aggregate(txns: readonly Txn[]): MonthAggregate[] {
  const rows = new Map<string, MonthAggregate>();
  const row = (accountId: string, month: MonthKey) => {
    const key = `${accountId}|${month}`;
    let found = rows.get(key);
    if (!found) {
      found = { accountId, month, income: 0, expense: 0, transfersIn: 0, transfersOut: 0, adjustments: 0 };
      rows.set(key, found);
    }
    return found;
  };
  for (const txn of txns) {
    const month = txn.on.slice(0, 7) as MonthKey;
    const from = row(txn.accountId, month);
    if (txn.kind === "income") from.income += txn.amount;
    if (txn.kind === "expense") from.expense += txn.amount;
    if (txn.kind === "adjustment") from.adjustments += txn.amount;
    if (txn.kind === "transfer") {
      from.transfersOut += txn.amount;
      row(txn.toAccountId!, month).transfersIn += txn.amount;
    }
  }
  return [...rows.values()];
}

function ledgerOf(
  txns: readonly Txn[],
  openings: readonly AccountOpening[],
  from: MonthKey,
  to: MonthKey,
  currentMonth?: MonthKey,
): Ledger {
  return buildMonthlyLedger({ aggregates: aggregate(txns), openings, from, to, currentMonth });
}

const bankOpening: AccountOpening = { accountId: "bank", openingBalanceMinor: 0, openingMonth: "2026-01" };

const month = (ledger: Ledger, key: MonthKey, accountId?: string) => {
  const rows = accountId ? ledger.byAccount[accountId] : ledger.total;
  const found = rows.find((row) => row.month === key);
  if (!found) throw new Error(`no ${key} in ledger`);
  return found;
};

describe("effect", () => {
  it("signs each kind on the from-side", () => {
    expect(effect("income", 100, "from")).toBe(100);
    expect(effect("expense", 100, "from")).toBe(-100);
    expect(effect("transfer", 100, "from")).toBe(-100);
    expect(effect("adjustment", 100, "from")).toBe(100);
    expect(effect("adjustment", -100, "from")).toBe(-100);
  });

  it("only transfers have a to-side", () => {
    expect(effect("transfer", 100, "to")).toBe(100);
    expect(effect("income", 100, "to")).toBe(0);
    expect(effect("expense", 100, "to")).toBe(0);
    expect(effect("adjustment", 100, "to")).toBe(0);
  });
});

describe("buildMonthlyLedger", () => {
  // 1. The spec's headline example.
  it("carries Jan's unspent ₹2,000 into Feb, so ₹12,000 is available", () => {
    const ledger = ledgerOf(
      [
        { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-01-01" },
        { kind: "expense", accountId: "bank", amount: 8_000_00, on: "2026-01-20" },
        { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-02-01" },
      ],
      [bankOpening],
      "2026-01",
      "2026-02",
    );
    const jan = summarise(month(ledger, "2026-01"));
    const feb = summarise(month(ledger, "2026-02"));
    expect(jan.remaining).toBe(2_000_00);
    expect(feb.carriedForward).toBe(2_000_00);
    expect(feb.available).toBe(12_000_00);
    expect(feb.remaining).toBe(12_000_00);
    expect(month(ledger, "2026-02").opening).toBe(month(ledger, "2026-01").closing);
  });

  // 2. Editing an old month moves every later opening.
  it("an extra ₹500 spent in month 1 lowers months 2 and 3 by ₹500", () => {
    const base: Txn[] = [
      { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-01-01" },
      { kind: "expense", accountId: "bank", amount: 3_000_00, on: "2026-01-10" },
      { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-02-01" },
      { kind: "expense", accountId: "bank", amount: 9_000_00, on: "2026-02-10" },
      { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-03-01" },
    ];
    const edited = base.map((txn) => (txn.on === "2026-01-10" ? { ...txn, amount: txn.amount + 500_00 } : txn));
    const before = ledgerOf(base, [bankOpening], "2026-01", "2026-03");
    const after = ledgerOf(edited, [bankOpening], "2026-01", "2026-03");
    expect(month(after, "2026-02").opening).toBe(month(before, "2026-02").opening - 500_00);
    expect(month(after, "2026-03").opening).toBe(month(before, "2026-03").opening - 500_00);
    // And the reverse: removing ₹500 of spend opens both 500 higher.
    const lower = base.map((txn) => (txn.on === "2026-01-10" ? { ...txn, amount: txn.amount - 500_00 } : txn));
    const raised = ledgerOf(lower, [bankOpening], "2026-01", "2026-03");
    expect(month(raised, "2026-02").opening).toBe(month(before, "2026-02").opening + 500_00);
    expect(month(raised, "2026-03").opening).toBe(month(before, "2026-03").opening + 500_00);
  });

  // 3. Transfers move money between accounts and nowhere else.
  it("a ₹5,000 Bank → Cash transfer moves both balances and leaves the total, income and spent alone", () => {
    const openings: AccountOpening[] = [
      { accountId: "bank", openingBalanceMinor: 20_000_00, openingMonth: "2026-01" },
      { accountId: "cash", openingBalanceMinor: 0, openingMonth: "2026-01" },
    ];
    const ledger = ledgerOf(
      [{ kind: "transfer", accountId: "bank", toAccountId: "cash", amount: 5_000_00, on: "2026-01-05" }],
      openings,
      "2026-01",
      "2026-01",
    );
    expect(month(ledger, "2026-01", "bank").closing).toBe(15_000_00);
    expect(month(ledger, "2026-01", "cash").closing).toBe(5_000_00);
    const total = month(ledger, "2026-01");
    expect(total.closing).toBe(20_000_00);
    expect(total.income).toBe(0);
    expect(total.expense).toBe(0);
    expect(total.transfersIn).toBe(total.transfersOut);
    expect(summarise(total).spent).toBe(0);
  });

  // 4. Gap months: several empty months in a row.
  it("shows gap months with no activity and carries the balance through unchanged", () => {
    const ledger = ledgerOf(
      [
        { kind: "income", accountId: "bank", amount: 9_000_00, on: "2024-09-01" },
        { kind: "expense", accountId: "bank", amount: 1_000_00, on: "2024-09-15" },
        { kind: "income", accountId: "bank", amount: 9_000_00, on: "2025-03-01" },
      ],
      [{ accountId: "bank", openingBalanceMinor: 0, openingMonth: "2024-09" }],
      "2024-09",
      "2025-03",
    );
    expect(ledger.total.map((row) => row.month)).toEqual(monthRange("2024-09", "2025-03"));
    for (const key of monthRange("2024-10", "2025-02")) {
      const gap = month(ledger, key);
      expect(gap.isGap).toBe(true);
      expect(gap.opening).toBe(8_000_00);
      expect(gap.closing).toBe(gap.opening);
    }
    expect(month(ledger, "2025-03").opening).toBe(8_000_00);
    expect(month(ledger, "2025-03").isGap).toBe(false);
  });

  // 5. Deficits carry negative.
  it("a deficit carries forward negative, and the next salary lands on top of it", () => {
    const ledger = ledgerOf(
      [
        { kind: "income", accountId: "bank", amount: 50_000_00, on: "2026-02-01" },
        { kind: "expense", accountId: "bank", amount: 80_000_00, on: "2026-02-20" },
        { kind: "income", accountId: "bank", amount: 40_000_00, on: "2026-03-01" },
      ],
      [{ accountId: "bank", openingBalanceMinor: 0, openingMonth: "2026-02" }],
      "2026-02",
      "2026-03",
    );
    const feb = summarise(month(ledger, "2026-02"));
    const mar = summarise(month(ledger, "2026-03"));
    expect(feb.remaining).toBe(-30_000_00);
    expect(feb.isDeficit).toBe(true);
    expect(mar.carriedForward).toBe(-30_000_00);
    expect(mar.available).toBe(mar.carriedForward + 40_000_00);
    expect(mar.isDeficit).toBe(false);
  });

  // 6. An account that opens mid-history.
  it("adds Cash's ₹3,000 opening balance once, from 2026-08 onward", () => {
    const openings: AccountOpening[] = [
      { accountId: "bank", openingBalanceMinor: 10_000_00, openingMonth: "2026-06" },
      { accountId: "cash", openingBalanceMinor: 3_000_00, openingMonth: "2026-08" },
    ];
    const ledger = ledgerOf(
      [{ kind: "expense", accountId: "cash", amount: 250_00, on: "2026-09-03" }],
      openings,
      "2026-06",
      "2026-10",
    );
    expect(month(ledger, "2026-07", "cash").closing).toBe(0);
    expect(month(ledger, "2026-08", "cash").opening).toBe(3_000_00);
    // No transactions in Aug, yet it contributes from its opening month.
    expect(month(ledger, "2026-08", "cash").closing).toBe(3_000_00);
    expect(month(ledger, "2026-09", "cash").opening).toBe(3_000_00);
    expect(month(ledger, "2026-10", "cash").opening).toBe(2_750_00);
    expect(month(ledger, "2026-07").closing).toBe(10_000_00);
    expect(month(ledger, "2026-08").opening).toBe(13_000_00);
  });

  it("an opening balance with no transactions contributes to every month from its opening month", () => {
    const ledger = ledgerOf(
      [],
      [{ accountId: "wallet", openingBalanceMinor: 1_200_00, openingMonth: "2026-03" }],
      "2026-01",
      "2026-05",
    );
    expect(ledger.byAccount.wallet.map((row) => row.closing)).toEqual([0, 0, 1_200_00, 1_200_00, 1_200_00]);
    expect(ledger.total.every((row) => row.isGap)).toBe(true);
  });

  it("applies an opening month before the range to the first month, and never one after it", () => {
    const ledger = ledgerOf(
      [],
      [
        { accountId: "early", openingBalanceMinor: 100_00, openingMonth: "2025-01" },
        { accountId: "late", openingBalanceMinor: 900_00, openingMonth: "2027-01" },
        { accountId: "always", openingBalanceMinor: 50_00, openingMonth: null },
      ],
      "2026-01",
      "2026-02",
    );
    expect(month(ledger, "2026-01", "early").opening).toBe(100_00);
    expect(month(ledger, "2026-02", "late").closing).toBe(0);
    expect(month(ledger, "2026-01", "always").opening).toBe(50_00);
  });

  // 7. Adjustments move the balance and nothing else.
  it("adjustments change closing only, never income or spent", () => {
    const without = ledgerOf(
      [
        { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-01-01" },
        { kind: "expense", accountId: "bank", amount: 4_000_00, on: "2026-01-05" },
      ],
      [bankOpening],
      "2026-01",
      "2026-02",
    );
    const withAdjustments = ledgerOf(
      [
        { kind: "income", accountId: "bank", amount: 10_000_00, on: "2026-01-01" },
        { kind: "expense", accountId: "bank", amount: 4_000_00, on: "2026-01-05" },
        { kind: "adjustment", accountId: "bank", amount: 733_00, on: "2026-01-31" },
        { kind: "adjustment", accountId: "bank", amount: -33_00, on: "2026-01-31" },
      ],
      [bankOpening],
      "2026-01",
      "2026-02",
    );
    const before = summarise(month(without, "2026-01"));
    const after = summarise(month(withAdjustments, "2026-01"));
    expect(after.income).toBe(before.income);
    expect(after.spent).toBe(before.spent);
    expect(after.adjustments).toBe(700_00);
    expect(after.remaining).toBe(before.remaining + 700_00);
    expect(month(withAdjustments, "2026-02").opening).toBe(before.remaining + 700_00);
  });

  // 8. Fractional paise.
  it("keeps ₹17.50 as 1750 paise and round-trips it through formatMoney / parseMoneyInput", () => {
    const amount = parseMoneyInput("17.50");
    expect(amount).toBe(1750);
    const ledger = ledgerOf(
      [
        { kind: "income", accountId: "bank", amount: 100_00, on: "2026-01-01" },
        { kind: "expense", accountId: "bank", amount: amount!, on: "2026-01-02" },
        { kind: "expense", accountId: "bank", amount: 5, on: "2026-01-03" },
      ],
      [bankOpening],
      "2026-01",
      "2026-01",
    );
    const closing = month(ledger, "2026-01").closing;
    expect(closing).toBe(8245);
    expect(Number.isSafeInteger(closing)).toBe(true);
    expect(formatMoney(closing)).toBe("₹82.45");
    expect(parseMoneyInput(formatMoney(closing))).toBe(closing);
    expect(parseMoneyInput(formatMoney(amount!))).toBe(1750);
  });

  it("uses balancesBefore as the first month's prior activity", () => {
    const ledger = buildMonthlyLedger({
      aggregates: [],
      openings: [{ accountId: "bank", openingBalanceMinor: 1_000_00, openingMonth: "2025-01" }],
      balancesBefore: { bank: 2_500_00, ghost: 300_00 },
      from: "2026-01",
      to: "2026-01",
    });
    expect(month(ledger, "2026-01", "bank").opening).toBe(3_500_00);
    // An account seen only in balancesBefore still appears.
    expect(month(ledger, "2026-01", "ghost").opening).toBe(300_00);
    expect(month(ledger, "2026-01").opening).toBe(3_800_00);
  });

  it("merges two aggregate rows for the same account and month", () => {
    const zero = { income: 0, expense: 0, transfersIn: 0, transfersOut: 0, adjustments: 0 };
    const ledger = buildMonthlyLedger({
      aggregates: [
        { accountId: "cash", month: "2026-01", ...zero, income: 100, expense: 30, transfersOut: 5, adjustments: 2 },
        { accountId: "cash", month: "2026-01", ...zero, transfersIn: 40 },
      ],
      openings: [],
      from: "2026-01",
      to: "2026-01",
    });
    expect(month(ledger, "2026-01", "cash")).toMatchObject({
      income: 100,
      expense: 30,
      transfersIn: 40,
      transfersOut: 5,
      adjustments: 2,
      closing: 107,
    });
  });

  it("never builds a month after the current one, and flags the current month in progress", () => {
    const ledger = ledgerOf(
      [{ kind: "income", accountId: "bank", amount: 1_000_00, on: "2026-11-01" }],
      [bankOpening],
      "2026-10",
      "2027-02",
      "2026-11",
    );
    expect(ledger.total.map((row) => row.month)).toEqual(["2026-10", "2026-11"]);
    expect(ledger.byAccount.bank.map((row) => row.month)).toEqual(["2026-10", "2026-11"]);
    expect(month(ledger, "2026-10").isInProgress).toBe(false);
    expect(month(ledger, "2026-11").isInProgress).toBe(true);
    expect(month(ledger, "2026-11", "bank").isInProgress).toBe(true);
    expect(summarise(month(ledger, "2026-11")).isInProgress).toBe(true);
  });

  it("returns empty months for an empty range", () => {
    const ledger = ledgerOf([], [bankOpening], "2026-03", "2026-01");
    expect(ledger.total).toEqual([]);
    expect(ledger.byAccount.bank).toEqual([]);
  });

  it("refuses sums that are not safe integers", () => {
    expect(() =>
      buildMonthlyLedger({
        aggregates: [],
        openings: [
          { accountId: "a", openingBalanceMinor: Number.MAX_SAFE_INTEGER, openingMonth: "2026-01" },
          { accountId: "b", openingBalanceMinor: Number.MAX_SAFE_INTEGER, openingMonth: "2026-01" },
        ],
        from: "2026-01",
        to: "2026-01",
      }),
    ).toThrow(RangeError);
    expect(() =>
      closingOf({ opening: Number.MAX_SAFE_INTEGER, income: 1, expense: 0, transfersIn: 0, transfersOut: 0, adjustments: 0 }),
    ).toThrow(RangeError);
  });

  it("matches a brute-force, row-by-row computation over a two-year fixture", () => {
    const from: MonthKey = "2024-11";
    const to = addMonths(from, 23);
    const accounts = ["bank", "cash", "wallet"];
    const openings: AccountOpening[] = [
      { accountId: "bank", openingBalanceMinor: 25_000_00, openingMonth: "2024-11" },
      { accountId: "cash", openingBalanceMinor: 3_000_00, openingMonth: "2025-08" },
      { accountId: "wallet", openingBalanceMinor: -500_00, openingMonth: "2025-01" },
    ];
    // A deterministic generator (no Math.random): a linear congruential walk.
    let seed = 12345;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const kinds: TransactionKind[] = ["income", "expense", "expense", "expense", "transfer", "adjustment"];
    const txns: Txn[] = [];
    for (const key of monthRange(from, to)) {
      if (key === "2025-03") continue;
      for (let i = 0; i < 40; i += 1) {
        const kind = kinds[next(kinds.length)];
        const accountId = accounts[next(accounts.length)];
        const day = String(1 + next(28)).padStart(2, "0");
        const amount = 1 + next(500_000);
        if (kind === "transfer") {
          const toAccountId = accounts[(accounts.indexOf(accountId) + 1 + next(2)) % accounts.length];
          txns.push({ kind, accountId, toAccountId, amount, on: `${key}-${day}` });
        } else {
          txns.push({ kind, accountId, amount: kind === "adjustment" ? amount - 250_000 || 1 : amount, on: `${key}-${day}` });
        }
      }
    }
    const ledger = ledgerOf(txns, openings, from, to);

    for (const accountId of accounts) {
      const opening = openings.find((row) => row.accountId === accountId)!;
      monthRange(from, to).forEach((key, index) => {
        const end = monthBounds(key).to;
        let balance = opening.openingMonth! <= key ? opening.openingBalanceMinor : 0;
        for (const txn of txns) {
          if (txn.on > end) continue;
          if (txn.accountId === accountId) balance += effect(txn.kind, txn.amount, "from");
          if (txn.toAccountId === accountId) balance += effect(txn.kind, txn.amount, "to");
        }
        expect(ledger.byAccount[accountId][index].closing).toBe(balance);
      });
    }
    // Transfers cancel in the total, and the total is the per-account sum.
    for (const [index, row] of ledger.total.entries()) {
      expect(row.transfersIn).toBe(row.transfersOut);
      expect(row.closing).toBe(accounts.reduce((sum, id) => sum + ledger.byAccount[id][index].closing, 0));
    }
  });
});

describe("summarise", () => {
  it("names the fields as the UI does", () => {
    expect(
      summarise({
        month: "2026-02",
        opening: 2_000_00,
        income: 10_000_00,
        expense: 3_000_00,
        transfersIn: 0,
        transfersOut: 0,
        adjustments: -100_00,
        closing: 8_900_00,
        isGap: false,
        isInProgress: false,
      }),
    ).toEqual({
      month: "2026-02",
      carriedForward: 2_000_00,
      income: 10_000_00,
      available: 12_000_00,
      spent: 3_000_00,
      adjustments: -100_00,
      remaining: 8_900_00,
      isDeficit: false,
      isGap: false,
      isInProgress: false,
    });
  });
});

describe("history bounds", () => {
  it("starts at the earliest opening or first-transaction month", () => {
    expect(ledgerStart(["2025-03", null, "2024-09", undefined, "2026-01"])).toBe("2024-09");
    expect(ledgerStart([null, undefined])).toBeNull();
    expect(ledgerStart([])).toBeNull();
  });

  it("clamps a requested range to [start, current month]", () => {
    const bounds = { start: "2024-09" as MonthKey, currentMonth: "2026-11" as MonthKey };
    expect(clampLedgerRange({ from: "2024-01", to: "2027-05" }, bounds)).toEqual({ from: "2024-09", to: "2026-11" });
    expect(clampLedgerRange({ from: "2025-01", to: "2025-06" }, bounds)).toEqual({ from: "2025-01", to: "2025-06" });
    expect(clampLedgerRange({ from: "2027-01", to: "2027-03" }, bounds)).toBeNull();
    expect(clampLedgerRange({ from: "2024-01", to: "2024-05" }, bounds)).toBeNull();
    expect(clampLedgerRange({ from: "2025-01", to: "2025-06" }, { ...bounds, start: null })).toBeNull();
  });

  it("lists every month of a range, across year ends", () => {
    expect(monthRange("2024-11", "2025-02")).toEqual(["2024-11", "2024-12", "2025-01", "2025-02"]);
    expect(monthRange("2025-02", "2025-02")).toEqual(["2025-02"]);
  });
});

describe("reconcile maths", () => {
  it("posts actual − computed", () => {
    // A deficit on paper while the bank actually holds money.
    expect(reconcileDifference(-10_000_00, 60_000_00)).toBe(70_000_00);
    expect(reconcileDifference(10_000_00, 9_520_50)).toBe(-479_50);
    expect(reconcileDifference(5_000_00, 5_000_00)).toBe(0);
  });

  it("caps the adjustment at ₹1 crore and refuses unsafe numbers", () => {
    expect(isPostableDifference(1_00_00_000_00)).toBe(true);
    expect(isPostableDifference(-1_00_00_000_01)).toBe(false);
    expect(() => reconcileDifference(-Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER)).toThrow(RangeError);
  });
});
