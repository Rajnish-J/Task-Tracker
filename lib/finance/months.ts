// View-models for the Months page (spec 6). Pure and framework-free: they take
// the ledger's total months (lib/finance/ledger.ts) and shape them for the
// carry-forward chain. No React or database imports.

import type { TransactionKind } from "@/lib/finance/constants";
import { effect, summarise, type LedgerMonth, type MonthSummary } from "@/lib/finance/ledger";
import { monthYear, type MonthKey } from "@/lib/finance/month";

// One line of the chain: a month with activity (or the month in progress), or
// a run of consecutive months with no transactions collapsed into one line.
export type ChainRow =
  | { type: "month"; summary: MonthSummary }
  | {
      type: "gap";
      // Oldest and newest month of the run.
      from: MonthKey;
      to: MonthKey;
      months: number;
      // The balance that passes through untouched.
      carried: number;
    };

export type YearGroup = {
  year: number;
  rows: ChainRow[];
  incomeMinor: number;
  spentMinor: number;
  // Income − spent.
  netMinor: number;
};

// The row's newest month, which decides the year it is listed under.
export function rowMonth(row: ChainRow): MonthKey {
  return row.type === "month" ? row.summary.month : row.to;
}

// Months oldest → newest in, rows newest → oldest out. Consecutive gap months
// (no transactions in any account) collapse into one row; the month in
// progress always keeps its own row so "so far" stays visible.
export function buildChainRows(months: readonly LedgerMonth[]): ChainRow[] {
  const rows: ChainRow[] = [];
  let run: LedgerMonth[] = [];

  const flush = () => {
    if (run.length === 0) return;
    rows.push({
      type: "gap",
      from: run[0].month,
      to: run[run.length - 1].month,
      months: run.length,
      carried: run[run.length - 1].closing,
    });
    run = [];
  };

  for (const month of months) {
    if (month.isGap && !month.isInProgress) {
      run.push(month);
      continue;
    }
    flush();
    rows.push({ type: "month", summary: summarise(month) });
  }
  flush();
  return rows.reverse();
}

// Rows (newest first) → one group per calendar year, newest first, each with
// its income, spent and net.
export function groupChainByYear(rows: readonly ChainRow[]): YearGroup[] {
  const groups: YearGroup[] = [];
  for (const row of rows) {
    const { year } = monthYear(rowMonth(row));
    let group = groups[groups.length - 1];
    if (!group || group.year !== year) {
      group = { year, rows: [], incomeMinor: 0, spentMinor: 0, netMinor: 0 };
      groups.push(group);
    }
    group.rows.push(row);
    if (row.type === "month") {
      group.incomeMinor += row.summary.income;
      group.spentMinor += row.summary.spent;
      group.netMinor = group.incomeMinor - group.spentMinor;
    }
  }
  return groups;
}

// The Adjustments column is shown only when some month has one.
export function chainHasAdjustments(rows: readonly ChainRow[]): boolean {
  return rows.some((row) => row.type === "month" && row.summary.adjustments !== 0);
}

// The account filter (`?account=`): a known, non-archived account of the
// user, else all accounts. `fellBack` is true when something was asked for
// and ignored, so the page can say so.
export function resolveAccountParam(
  raw: string | readonly string[] | undefined,
  accounts: readonly { id: string; archived: boolean }[],
): { accountId: string | null; fellBack: boolean } {
  const value = Array.isArray(raw) ? raw[0] : (raw as string | undefined);
  if (value === undefined || value === "") return { accountId: null, fellBack: false };
  const match = accounts.find((account) => account.id === value && !account.archived);
  return match ? { accountId: match.id, fellBack: false } : { accountId: null, fellBack: true };
}

// ---------------------------------------------------------------------------
// The month statement (FT-MONTH-02)
// ---------------------------------------------------------------------------

// The slice of a transaction row a statement needs (TransactionRow satisfies it).
export type StatementSource = {
  id: string;
  kind: TransactionKind;
  amountMinor: number;
  occurredOn: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
};

export type StatementRow<T extends StatementSource> = {
  row: T;
  // The signed change the row makes to the balance the statement shows. Zero
  // for a transfer on the all-accounts statement.
  effectMinor: number;
  // The balance right after this row.
  balanceAfter: number;
};

export type StatementDay<T extends StatementSource> = {
  date: string;
  items: StatementRow<T>[];
  incomeMinor: number;
  spentMinor: number;
  // The day's net effect on the balance.
  netMinor: number;
};

export type CategoryTotal = {
  // null: spent without a category.
  categoryId: string | null;
  name: string;
  icon: string | null;
  spentMinor: number;
  // 0–100, one decimal.
  sharePct: number;
};

export type Statement<T extends StatementSource> = {
  opening: number;
  closing: number;
  days: StatementDay<T>[];
  categories: CategoryTotal[];
  adjustments: StatementRow<T>[];
  incomeMinor: number;
  spentMinor: number;
  adjustmentsMinor: number;
  // Transfers in and out of the scoped account (always 0 for all accounts).
  transfersInMinor: number;
  transfersOutMinor: number;
};

// A row's effect on the statement's balance. All accounts: income +, expense
// −, adjustment (signed) and transfers neutral. One account: the from-side
// effect, plus the amount when it is the receiving side of a transfer.
export function statementEffect(row: StatementSource, accountId: string | null): number {
  if (accountId === null) return row.kind === "transfer" ? 0 : effect(row.kind, row.amountMinor, "from");
  let total = 0;
  if (row.accountId === accountId) total += effect(row.kind, row.amountMinor, "from");
  if (row.toAccountId === accountId) total += effect(row.kind, row.amountMinor, "to");
  return total;
}

// `rows` newest first (the Transactions page order). The running balance is
// the closing balance minus the effect of every newer row, so the oldest row's
// "before" is the opening and the newest row's "after" is the closing.
// closing = opening + Σ effect, so opening + activity = closing by construction.
export function buildStatement<T extends StatementSource>(
  opening: number,
  rows: readonly T[],
  accountId: string | null,
): Statement<T> {
  let activity = 0;
  const effects = rows.map((row) => {
    const value = statementEffect(row, accountId);
    activity += value;
    return value;
  });
  const closing = opening + activity;
  if (!Number.isSafeInteger(closing)) throw new RangeError("Statement closing is not a safe integer");

  let running = closing;
  const days: StatementDay<T>[] = [];
  const adjustments: StatementRow<T>[] = [];
  const spendByCategory = new Map<string | null, CategoryTotal>();
  const totals = { income: 0, spent: 0, adjustments: 0, transfersIn: 0, transfersOut: 0 };

  rows.forEach((row, index) => {
    const entry: StatementRow<T> = { row, effectMinor: effects[index], balanceAfter: running };
    running -= effects[index];

    let day = days[days.length - 1];
    if (!day || day.date !== row.occurredOn) {
      day = { date: row.occurredOn, items: [], incomeMinor: 0, spentMinor: 0, netMinor: 0 };
      days.push(day);
    }
    day.items.push(entry);
    day.netMinor += effects[index];

    if (row.kind === "income") {
      day.incomeMinor += row.amountMinor;
      totals.income += row.amountMinor;
    } else if (row.kind === "expense") {
      day.spentMinor += row.amountMinor;
      totals.spent += row.amountMinor;
      const existing = spendByCategory.get(row.categoryId);
      if (existing) existing.spentMinor += row.amountMinor;
      else {
        spendByCategory.set(row.categoryId, {
          categoryId: row.categoryId,
          name: row.categoryName ?? "Uncategorised",
          icon: row.categoryIcon,
          spentMinor: row.amountMinor,
          sharePct: 0,
        });
      }
    } else if (row.kind === "adjustment") {
      totals.adjustments += row.amountMinor;
      adjustments.push(entry);
    } else if (accountId !== null) {
      if (row.accountId === accountId) totals.transfersOut += row.amountMinor;
      if (row.toAccountId === accountId) totals.transfersIn += row.amountMinor;
    }
  });

  const categories = [...spendByCategory.values()]
    .map((category) => ({
      ...category,
      sharePct: totals.spent === 0 ? 0 : Math.round((category.spentMinor * 1000) / totals.spent) / 10,
    }))
    .sort((a, b) => b.spentMinor - a.spentMinor || a.name.localeCompare(b.name));

  return {
    opening,
    closing,
    days,
    categories,
    adjustments,
    incomeMinor: totals.income,
    spentMinor: totals.spent,
    adjustmentsMinor: totals.adjustments,
    transfersInMinor: totals.transfersIn,
    transfersOutMinor: totals.transfersOut,
  };
}
