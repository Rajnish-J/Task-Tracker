// The carry-forward ledger (spec 3). Pure and framework-free: the SQL layer
// (lib/finance/data.ts) hands it per-month sums, and it builds the chain
//
//   closing(a, m)   = opening(a, m) + income − expense + transfersIn − transfersOut + adjustments
//   opening(a, m+1) = closing(a, m)          ← the carry-forward
//
// Nothing is stored: editing an old month changes the sums, and every later
// month's opening follows on the next render. All maths is on integer paise.

import type { TransactionKind } from "@/lib/finance/constants";
import { addMonths, compareMonths, type MonthKey } from "@/lib/finance/month";

// One account's sums for one calendar month. Every field is ≥ 0 except
// adjustments, which is signed.
export type MonthAggregate = {
  accountId: string;
  month: MonthKey;
  income: number;
  expense: number;
  transfersIn: number;
  transfersOut: number;
  adjustments: number;
};

// The account's opening balance and the month it applies from. A null month
// means "from the very start": the data layer resolves a missing openingDate
// to the month of the account's first transaction, so null only remains for
// an account with no transactions at all.
export type AccountOpening = {
  accountId: string;
  openingBalanceMinor: number;
  openingMonth: MonthKey | null;
};

export type LedgerMonth = {
  month: MonthKey;
  opening: number;
  income: number;
  expense: number;
  transfersIn: number;
  transfersOut: number;
  adjustments: number;
  closing: number;
  // No transactions in this month (for the total: in no account).
  isGap: boolean;
  // The current month: its closing is "so far", not final.
  isInProgress: boolean;
};

export type Ledger = {
  byAccount: Record<string, LedgerMonth[]>;
  total: LedgerMonth[];
};

export type BuildLedgerInput = {
  aggregates: readonly MonthAggregate[];
  openings: readonly AccountOpening[];
  // Per account: Σ effect of every transaction before `from`. Opening
  // balances are NOT included; the builder adds them itself.
  balancesBefore?: Readonly<Record<string, number>>;
  from: MonthKey;
  to: MonthKey;
  // The user's current month. Months after it are never built (future months
  // are not shown), and it is flagged isInProgress.
  currentMonth?: MonthKey;
};

// Which side of a transaction an account is on: `from` is accountId, `to` is
// toAccountId (only transfers have one).
export type EffectSide = "from" | "to";

// The signed change a transaction makes to one account's balance.
export function effect(kind: TransactionKind, amount: number, side: EffectSide): number {
  if (side === "to") return kind === "transfer" ? amount : 0;
  switch (kind) {
    case "income":
      return amount;
    case "expense":
    case "transfer":
      return -amount;
    case "adjustment":
      // Stored signed.
      return amount;
  }
}

function safeAdd(a: number, b: number): number {
  const sum = a + b;
  if (!Number.isSafeInteger(sum)) {
    throw new RangeError(`Ledger sum is not a safe integer: ${a} + ${b}`);
  }
  return sum;
}

// Every month from `from` to `to`, inclusive. Empty when from > to.
export function monthRange(from: MonthKey, to: MonthKey): MonthKey[] {
  const months: MonthKey[] = [];
  for (let month = from; compareMonths(month, to) <= 0; month = addMonths(month, 1)) {
    months.push(month);
  }
  return months;
}

// closing = opening + income − expense + transfersIn − transfersOut + adjustments
export function closingOf(month: Omit<LedgerMonth, "closing" | "month" | "isGap" | "isInProgress">): number {
  let closing = month.opening;
  closing = safeAdd(closing, month.income);
  closing = safeAdd(closing, -month.expense);
  closing = safeAdd(closing, month.transfersIn);
  closing = safeAdd(closing, -month.transfersOut);
  closing = safeAdd(closing, month.adjustments);
  return closing;
}

const SUM_FIELDS = ["opening", "income", "expense", "transfersIn", "transfersOut", "adjustments", "closing"] as const;

function emptyMonth(month: MonthKey): LedgerMonth {
  return {
    month,
    opening: 0,
    income: 0,
    expense: 0,
    transfersIn: 0,
    transfersOut: 0,
    adjustments: 0,
    closing: 0,
    isGap: true,
    isInProgress: false,
  };
}

// The carry-forward chain for every account and for the total, one entry per
// month in [from, to], gap months included.
export function buildMonthlyLedger({
  aggregates,
  openings,
  balancesBefore = {},
  from,
  to,
  currentMonth,
}: BuildLedgerInput): Ledger {
  const last = currentMonth !== undefined && compareMonths(currentMonth, to) < 0 ? currentMonth : to;
  const months = monthRange(from, last);

  const aggregateByKey = new Map<string, MonthAggregate>();
  const accountIds = new Set<string>();
  for (const aggregate of aggregates) {
    accountIds.add(aggregate.accountId);
    const key = `${aggregate.accountId}|${aggregate.month}`;
    const existing = aggregateByKey.get(key);
    if (!existing) {
      aggregateByKey.set(key, { ...aggregate });
      continue;
    }
    // Two rows for one account-month (the from- and to-side halves): merge.
    existing.income = safeAdd(existing.income, aggregate.income);
    existing.expense = safeAdd(existing.expense, aggregate.expense);
    existing.transfersIn = safeAdd(existing.transfersIn, aggregate.transfersIn);
    existing.transfersOut = safeAdd(existing.transfersOut, aggregate.transfersOut);
    existing.adjustments = safeAdd(existing.adjustments, aggregate.adjustments);
  }
  const openingById = new Map<string, AccountOpening>();
  for (const opening of openings) {
    accountIds.add(opening.accountId);
    openingById.set(opening.accountId, opening);
  }
  for (const accountId of Object.keys(balancesBefore)) accountIds.add(accountId);

  const byAccount: Record<string, LedgerMonth[]> = {};
  for (const accountId of [...accountIds].sort()) {
    const opening = openingById.get(accountId);
    const openingBalance = opening?.openingBalanceMinor ?? 0;
    const openingMonth = opening?.openingMonth ?? null;

    // Balance at the start of `from`: prior effects, plus the opening balance
    // when it applied before the range.
    let running = balancesBefore[accountId] ?? 0;
    if (openingMonth === null || compareMonths(openingMonth, from) < 0) {
      running = safeAdd(running, openingBalance);
    }

    byAccount[accountId] = months.map((month) => {
      let monthOpening = running;
      if (openingMonth !== null && openingMonth === month) {
        monthOpening = safeAdd(monthOpening, openingBalance);
      }
      const aggregate = aggregateByKey.get(`${accountId}|${month}`);
      const fields = {
        opening: monthOpening,
        income: aggregate?.income ?? 0,
        expense: aggregate?.expense ?? 0,
        transfersIn: aggregate?.transfersIn ?? 0,
        transfersOut: aggregate?.transfersOut ?? 0,
        adjustments: aggregate?.adjustments ?? 0,
      };
      const closing = closingOf(fields);
      running = closing;
      return { month, ...fields, closing, isGap: aggregate === undefined, isInProgress: month === currentMonth };
    });
  }

  const total = months.map((month, index) => {
    const sum = emptyMonth(month);
    sum.isInProgress = month === currentMonth;
    for (const rows of Object.values(byAccount)) {
      const row = rows[index];
      for (const field of SUM_FIELDS) sum[field] = safeAdd(sum[field], row[field]);
      if (!row.isGap) sum.isGap = false;
    }
    return sum;
  });

  return { byAccount, total };
}

// The UI's words for one month (spec 3 §1): Carried forward, Available,
// Spent, Remaining. Overspent when the month closes below zero.
export type MonthSummary = {
  month: MonthKey;
  carriedForward: number;
  income: number;
  available: number;
  spent: number;
  adjustments: number;
  remaining: number;
  // Closed below zero: shown as "Overspent" in the destructive colour. The
  // negative balance carries into the next month as is.
  isDeficit: boolean;
  isGap: boolean;
  isInProgress: boolean;
};

export function summarise(month: LedgerMonth): MonthSummary {
  return {
    month: month.month,
    carriedForward: month.opening,
    income: month.income,
    available: safeAdd(month.opening, month.income),
    spent: month.expense,
    adjustments: month.adjustments,
    remaining: month.closing,
    isDeficit: month.closing < 0,
    isGap: month.isGap,
    isInProgress: month.isInProgress,
  };
}

// The ledger's natural start: the earliest of every account's opening month
// and the first transaction month. Months before it are not shown. Null when
// there is no history at all.
export function ledgerStart(months: Iterable<MonthKey | null | undefined>): MonthKey | null {
  let start: MonthKey | null = null;
  for (const month of months) {
    if (month && (start === null || compareMonths(month, start) < 0)) start = month;
  }
  return start;
}

// The months a page may show for a requested range: never before the start
// of history, never after the current month. Null when nothing is left.
export function clampLedgerRange(
  range: { from: MonthKey; to: MonthKey },
  bounds: { start: MonthKey | null; currentMonth: MonthKey },
): { from: MonthKey; to: MonthKey } | null {
  if (bounds.start === null) return null;
  const from = compareMonths(range.from, bounds.start) < 0 ? bounds.start : range.from;
  const to = compareMonths(range.to, bounds.currentMonth) > 0 ? bounds.currentMonth : range.to;
  return compareMonths(from, to) <= 0 ? { from, to } : null;
}
