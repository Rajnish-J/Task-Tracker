// Pure helpers for the Overview page (spec 4). No I/O, so the components and
// the tests share them.

import type { LedgerMonth, MonthSummary } from "@/lib/finance/ledger";
import { sumMinor } from "@/lib/finance/money";
import { addMonths, compareMonths, type MonthKey } from "@/lib/finance/month";

// Spent against available for the hero's bar. `pct` is unclamped (it may
// exceed 100), and null when nothing was available and nothing was spent.
// `overspentBy` is > 0 only when the month spent more than it had.
export type SpendProgress = { pct: number | null; overspentBy: number };

export function spendProgress(summary: Pick<MonthSummary, "available" | "spent">): SpendProgress {
  const { available, spent } = summary;
  const overspentBy = spent > available ? spent - Math.max(available, 0) : 0;
  if (available <= 0) return { pct: spent > 0 ? null : 0, overspentBy };
  return { pct: (spent / available) * 100, overspentBy };
}

// Where the selected month sits against the user's history.
//   empty        no accounts and no transactions yet
//   before-start the month is before the first month of history
//   ok           the ledger has the month
export type OverviewMonthState = "empty" | "before-start" | "ok";

export function overviewMonthState(month: MonthKey, historyStart: MonthKey | null): OverviewMonthState {
  if (historyStart === null) return "empty";
  return compareMonths(month, historyStart) < 0 ? "before-start" : "ok";
}

// The month before and after, for the hero's "from Oct" / "carries to Dec".
export function adjacentMonths(month: MonthKey): { previous: MonthKey; next: MonthKey } {
  return { previous: addMonths(month, -1), next: addMonths(month, 1) };
}

// One card of the account strip (FT-OVER-02).
export type AccountStripItem = {
  id: string;
  name: string;
  icon: string | null;
  type: string;
  // The account's closing for the month ("so far" in the current month).
  balance: number;
  // The month's change: closing − carried forward.
  netChange: number;
  archived: boolean;
};

export type AccountStrip = {
  items: AccountStripItem[];
  // Σ every account's closing, hidden ones included, so it always equals the
  // hero's Remaining.
  total: number;
};

type StripAccount = { id: string; name: string; icon: string | null; type: string; archivedAt: Date | null };

// The strip for a month: active accounts, plus archived ones that still hold
// money (shown muted). Archived accounts at zero are hidden, but they stay in
// the total, which is the ledger's total closing.
export function buildAccountStrip(
  accounts: readonly StripAccount[],
  byAccount: Readonly<Record<string, Pick<MonthSummary, "carriedForward" | "remaining">>>,
): AccountStrip {
  const items: AccountStripItem[] = [];
  for (const account of accounts) {
    const summary = byAccount[account.id];
    const balance = summary?.remaining ?? 0;
    const archived = account.archivedAt !== null;
    if (archived && balance === 0) continue;
    items.push({
      id: account.id,
      name: account.name,
      icon: account.icon,
      type: account.type,
      balance,
      netChange: summary ? summary.remaining - summary.carriedForward : 0,
      archived,
    });
  }
  return { items, total: sumMinor(Object.values(byAccount).map((summary) => summary.remaining)) };
}

// One month of the 6-month trend (FT-OVER-05).
export type TrendPoint = {
  month: MonthKey;
  carriedForward: number;
  income: number;
  spent: number;
  closing: number;
  // No transactions: drawn as zero bars while the balance line continues.
  isGap: boolean;
};

export const TREND_MONTHS = 6;

// The first month of the trend window ending at `month`.
export function trendStart(month: MonthKey): MonthKey {
  return addMonths(month, -(TREND_MONTHS - 1));
}

export function toTrendPoints(months: readonly LedgerMonth[]): TrendPoint[] {
  return months.map((m) => ({
    month: m.month,
    carriedForward: m.opening,
    income: m.income,
    spent: m.expense,
    closing: m.closing,
    isGap: m.isGap,
  }));
}
