// Pure helpers for the Overview page (spec 4). No I/O, so the components and
// the tests share them.

import type { MonthSummary } from "@/lib/finance/ledger";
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
