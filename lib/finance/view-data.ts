// View-model loaders for finance pages. getOverviewData() is the Overview
// page's single entry point (spec 4): one Promise.all of the reads each
// widget needs. Each widget is settled on its own, so one failing read shows
// an error card in that widget and never blanks the page.
//
// Balances come only from the shared ledger loaders in lib/finance/data.ts,
// so every figure here equals the same figure on Months, Accounts and Budgets.

import { unstable_rethrow } from "next/navigation";

import { topBudgetsByUse, type ResolvedBudget } from "@/lib/finance/budgets";
import { getBudgetsForUser } from "@/lib/finance/budget-queries";
import {
  getFinanceAccountsForUser,
  getLedgerStartForUser,
  getMonthSummaryForUser,
  getVisibleLedgerForUser,
} from "@/lib/finance/data";
import { db } from "@/lib/db";
import { getDueRecurringForUser } from "@/lib/finance/recurring-queries";
import { getRecentTransactionsForUser } from "@/lib/finance/transaction-queries";
import { getFinanceUserId } from "@/lib/finance/session";
import type { MonthSummary } from "@/lib/finance/ledger";
import { currentMonth, type MonthKey } from "@/lib/finance/month";
import {
  adjacentMonths,
  buildAccountStrip,
  overviewMonthState,
  toTrendPoints,
  trendStart,
  type AccountStrip,
  type TrendPoint,
  type OverviewMonthState,
} from "@/lib/finance/overview";
import type { DueRecurring } from "@/lib/finance/recurring-queries";
import type { TransactionListItem } from "@/lib/finance/transaction-queries";

export type Section<T> = { ok: true; data: T } | { ok: false };

// A widget's read: its data, or { ok: false } after logging the error.
// Framework control flow (redirect, notFound, dynamic bail-outs) is rethrown.
async function settle<T>(name: string, read: () => Promise<T>): Promise<Section<T>> {
  try {
    return { ok: true, data: await read() };
  } catch (error) {
    unstable_rethrow(error);
    console.error(`[finance] overview widget "${name}" failed`, error);
    return { ok: false };
  }
}

export type OverviewHero = {
  summary: MonthSummary;
  previous: MonthKey;
  next: MonthKey;
};

export type OverviewData = {
  month: MonthKey;
  today: string;
  isCurrentMonth: boolean;
  // The first month of history, or null before there is any.
  historyStart: MonthKey | null;
  state: OverviewMonthState;
  hero: Section<OverviewHero | null>;
  accounts: Section<AccountStrip | null>;
  budgets: Section<OverviewBudgets | null>;
  // Only the current month has due items; null for past months.
  due: Section<DueRecurring | null>;
  recent: Section<TransactionListItem[] | null>;
  trend: Section<TrendPoint[]>;
};

export const OVERVIEW_RECENT_LIMIT = 8;

export type OverviewBudgets = {
  // The top budgets by % used (at most 5).
  top: ResolvedBudget[];
  // How many categories have a budget this month.
  count: number;
};

async function loadHero(userId: string, month: MonthKey, today: string): Promise<OverviewHero | null> {
  const summaries = await getMonthSummaryForUser(userId, month, today);
  if (!summaries) return null;
  return { summary: summaries.total, ...adjacentMonths(month) };
}

// Shares getMonthSummary with the hero (cache()d), so Σ balances = Remaining.
async function loadAccounts(userId: string, month: MonthKey, today: string): Promise<AccountStrip | null> {
  const [accounts, summaries] = await Promise.all([
    getFinanceAccountsForUser(userId),
    getMonthSummaryForUser(userId, month, today),
  ]);
  if (!summaries) return null;
  return buildAccountStrip(accounts, summaries.byAccount);
}

async function loadBudgets(userId: string, month: MonthKey): Promise<OverviewBudgets> {
  const { budgets } = await getBudgetsForUser(db, userId, month);
  return { top: topBudgetsByUse(budgets, 5), count: budgets.length };
}

// The 6 months ending at the selected month, from the shared ledger, clamped
// to the start of history (earlier months simply aren't drawn).
async function loadTrend(userId: string, month: MonthKey, today: string): Promise<TrendPoint[]> {
  const visible = await getVisibleLedgerForUser(userId, { from: trendStart(month), to: month }, today);
  return visible ? toTrendPoints(visible.ledger.total) : [];
}

export async function getOverviewData(month: MonthKey, today: string): Promise<OverviewData> {
  return getOverviewDataForUser(await getFinanceUserId(), month, today);
}

export async function getOverviewDataForUser(userId: string, month: MonthKey, today: string): Promise<OverviewData> {
  // The history start decides between the empty, before-start and normal
  // page; it is cache()d, so the widgets that also need it share the query.
  const historyStart = await getLedgerStartForUser(userId);
  const state = overviewMonthState(month, historyStart);
  const base = { month, today, isCurrentMonth: month === currentMonth(today), historyStart, state };

  if (state !== "ok") {
    const none = { ok: true, data: null } as const;
    return { ...base, hero: none, accounts: none, budgets: none, due: none, recent: none, trend: { ok: true, data: [] } };
  }

  const [hero, accounts, budgets, due, recent, trend] = await Promise.all([
    settle("hero", () => loadHero(userId, month, today)),
    settle("accounts", () => loadAccounts(userId, month, today)),
    settle("budgets", () => loadBudgets(userId, month)),
    settle("due", async () => (base.isCurrentMonth ? getDueRecurringForUser(db, userId, today) : null)),
    settle("recent", () => getRecentTransactionsForUser(db, userId, month, OVERVIEW_RECENT_LIMIT)),
    settle("trend", () => loadTrend(userId, month, today)),
  ]);
  return { ...base, hero, accounts, budgets, due, recent, trend };
}
