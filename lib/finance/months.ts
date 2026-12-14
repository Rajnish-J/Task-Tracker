// View-models for the Months page (spec 6). Pure and framework-free: they take
// the ledger's total months (lib/finance/ledger.ts) and shape them for the
// carry-forward chain. No React or database imports.

import { summarise, type LedgerMonth, type MonthSummary } from "@/lib/finance/ledger";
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
