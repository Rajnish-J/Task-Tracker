import { unstable_rethrow } from "next/navigation";
import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeCategories, financeSettings } from "@/lib/db/finance-schema";
import { explainCarryForward, type CarryForwardExplanation } from "@/lib/finance/carry-forward";
import { getBudgetsForUser, getBudgetsViewForUser } from "@/lib/finance/budget-queries";
import { hasOverBudget, type BudgetsView, type ResolvedBudgets } from "@/lib/finance/budgets";
import { clampLedgerRange, summarise, type Ledger, type MonthSummary } from "@/lib/finance/ledger";
import {
  getAccountBalancesForUser,
  getLedgerAccounts,
  getLedgerForUser,
  historyStartOf,
} from "@/lib/finance/ledger-queries";
import { addMonths, compareMonths, currentMonth, monthBounds, type MonthKey } from "@/lib/finance/month";
import {
  getAdjustmentsForUser,
  getCategoryInfosForUser,
  getCategoryMonthSumsForUser,
  type AdjustmentRow,
} from "@/lib/finance/report-queries";
import {
  buildKpis,
  buildMonthlyPoints,
  resolveReportRange,
  type CategoryInfo,
  type CategoryMonthSum,
  type MonthlyPoint,
  type ReportKpis,
  type ResolvedRange,
} from "@/lib/finance/reports";
import type { ReportRange } from "@/lib/finance/constants";
import type { LedgerMonth } from "@/lib/finance/ledger";
import { generateAutoOccurrencesCore, postOccurrenceCore } from "@/lib/finance/mutations";
import { getCategoryNodes } from "@/lib/finance/category-queries";
import { getDueRecurringForUser, getRecurringPageForUser, type DueRecurring, type RecurringPage } from "@/lib/finance/recurring-queries";
import { RECENT_DAYS, RECENT_LIMIT, usableRecent, type TransactionFormData } from "@/lib/finance/transaction-form";
import type { TransactionCursor, TransactionFilters } from "@/lib/finance/transaction-filters";
import {
  getCategoryUsageForUser,
  getRecentCombosForUser,
  getRecentDescriptionsForUser,
  getRecentTransactionsForUser,
  getTopExpensesForUser,
  getTransactionsForUser,
  getTransactionTotalsForUser,
  type TransactionListItem,
  type TransactionPage,
  type TransactionRow,
  type TransactionTotals,
} from "@/lib/finance/transaction-queries";
import { addDaysIso } from "@/lib/health/dates";
import { getFinanceUserId } from "@/lib/finance/session";
import { userCipher } from "@/lib/security/cipher";
import { byAccountOrder, openAccountRow } from "@/lib/finance/sealing";

export type FinanceSettings = typeof financeSettings.$inferSelect;
export type FinanceAccount = typeof financeAccounts.$inferSelect;

// Finance read layer. Every loader is scoped to the signed-in user and
// cache()d per request, so a layout and its page share one query.
//
// Balances (spec 3): every page — Overview, Months, Accounts, Reports — reads
// carried-forward, closing and balance values through getLedger /
// getVisibleLedger / getMonthSummary / getAccountBalances, which all go
// through the one pure builder in lib/finance/ledger.ts. Nothing is stored, so
// an edit to an old month shows up in every later month on the next render.
//
// Edge rules (FT-LEDGER-03): history starts at the earliest opening or
// transaction month; gap months carry the balance through; a negative closing
// carries forward negative ("Overspent"); an opening date inside a month
// applies from that month's opening; months after today's are never built,
// and today's month is "in progress".

// The user's settings row, or null before first-run setup (spec 11).
export async function getFinanceSettingsForUser(userId: string): Promise<FinanceSettings | null> {
  const settings = await db.query.financeSettings.findFirst({
    where: eq(financeSettings.userId, userId),
  });
  return settings ?? null;
}

export const getFinanceSettings = cache(async (): Promise<FinanceSettings | null> => {
  return getFinanceSettingsForUser(await getFinanceUserId());
});

// One of the user's accounts, or null when the id doesn't exist or belongs to
// someone else (the page answers notFound() either way).
export async function getFinanceAccountForUser(userId: string, accountId: string): Promise<FinanceAccount | null> {
  const account = await db.query.financeAccounts.findFirst({
    where: and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)),
  });
  if (!account) return null;
  return openAccountRow(await userCipher(userId), account);
}

export const getFinanceAccount = cache(async (accountId: string): Promise<FinanceAccount | null> => {
  return getFinanceAccountForUser(await getFinanceUserId(), accountId);
});

// Every account of the user, archived ones included, in the user's order.
export async function getFinanceAccountsForUser(userId: string): Promise<FinanceAccount[]> {
  const rows = await db.query.financeAccounts.findMany({
    where: eq(financeAccounts.userId, userId),
  });
  const cipher = await userCipher(userId);
  // Names are encrypted, so the name tie-break happens here, not in SQL.
  return rows.map((row) => openAccountRow(cipher, row)).sort(byAccountOrder);
}

export const getFinanceAccounts = cache(async (): Promise<FinanceAccount[]> => {
  return getFinanceAccountsForUser(await getFinanceUserId());
});

// Each account's earliest transaction date (either side), for the opening-date
// rule on the Accounts pages. Accounts with no transactions map to null.
export async function getAccountFirstActivityForUser(userId: string): Promise<Record<string, string | null>> {
  const accounts = await getLedgerAccounts(db, userId);
  return Object.fromEntries(accounts.map((account) => [account.accountId, account.firstActivityOn]));
}

export const getAccountFirstActivity = cache(async (): Promise<Record<string, string | null>> => {
  return getAccountFirstActivityForUser(await getFinanceUserId());
});

// cache() keys on argument identity, so the ledger loader takes primitives:
// the account filter is a sorted, comma-joined string, "*" for every account.
const ALL_ACCOUNTS = "*";

const getLedgerCached = cache(
  async (userId: string, from: MonthKey, to: MonthKey, accountKey: string, thisMonth: MonthKey): Promise<Ledger> => {
    const accountIds =
      accountKey === ALL_ACCOUNTS ? undefined : accountKey === "" ? [] : accountKey.split(",");
    return getLedgerForUser(db, userId, { from, to, accountIds, currentMonth: thisMonth });
  },
);

export type LedgerRequest = { from: MonthKey; to: MonthKey; accountIds?: readonly string[] };

// The carry-forward ledger for [from, to], per account and in total. Months
// after today's month are dropped and today's month is flagged in progress.
// Archived accounts are included unless accountIds leaves them out.
export function getLedgerForUserRange(userId: string, range: LedgerRequest, today: string): Promise<Ledger> {
  const accountKey = range.accountIds ? [...new Set(range.accountIds)].sort().join(",") : ALL_ACCOUNTS;
  return getLedgerCached(userId, range.from, range.to, accountKey, currentMonth(today));
}

export async function getLedger(range: LedgerRequest, today: string): Promise<Ledger> {
  return getLedgerForUserRange(await getFinanceUserId(), range, today);
}

// The first month of the user's history (earliest opening or transaction), or
// null before there is any.
export async function getLedgerStartForUser(userId: string): Promise<MonthKey | null> {
  return historyStartOf(await getLedgerAccounts(db, userId));
}

export const getLedgerStart = cache(async (): Promise<MonthKey | null> => {
  return getLedgerStartForUser(await getFinanceUserId());
});

// The ledger clamped to what a page may show: from the start of history to
// the current month. Null when the user has no history in the range.
export async function getVisibleLedgerForUser(
  userId: string,
  range: LedgerRequest,
  today: string,
): Promise<{ from: MonthKey; to: MonthKey; ledger: Ledger } | null> {
  const clamped = clampLedgerRange(range, { start: await getLedgerStartForUser(userId), currentMonth: currentMonth(today) });
  if (!clamped) return null;
  const ledger = await getLedgerForUserRange(userId, { ...clamped, accountIds: range.accountIds }, today);
  return { ...clamped, ledger };
}

export async function getVisibleLedger(range: LedgerRequest, today: string) {
  return getVisibleLedgerForUser(await getFinanceUserId(), range, today);
}

export type MonthSummaries = { total: MonthSummary; byAccount: Record<string, MonthSummary> };

// One month in the UI's words (Carried forward, Available, Spent, Remaining),
// in total and per account. Used by Overview and Months. Null for a month
// after the current one.
export async function getMonthSummaryForUser(userId: string, month: MonthKey, today: string): Promise<MonthSummaries | null> {
  const ledger = await getLedgerForUserRange(userId, { from: month, to: month }, today);
  if (ledger.total.length === 0) return null;
  const byAccount: Record<string, MonthSummary> = {};
  for (const [accountId, months] of Object.entries(ledger.byAccount)) {
    byAccount[accountId] = summarise(months[0]);
  }
  return { total: summarise(ledger.total[0]), byAccount };
}

export const getMonthSummary = cache(async (month: MonthKey, today: string): Promise<MonthSummaries | null> => {
  return getMonthSummaryForUser(await getFinanceUserId(), month, today);
});

// Each account's balance at the end of `asOf` (YYYY-MM-DD; pages pass the
// user's today).
export const getAccountBalances = cache(async (asOf: string): Promise<Record<string, number>> => {
  return getAccountBalancesForUser(db, await getFinanceUserId(), asOf);
});

// The month's effective budget per top-level expense category (the month's
// override, else the default) with its spend, plus spend that has no budget.
// Shared by Overview and Budgets (spec 8).
export const getBudgets = cache(async (month: MonthKey): Promise<ResolvedBudgets> => {
  const userId = await getFinanceUserId();
  return getBudgetsForUser(db, userId, month);
});

// The Budgets page's view of `month`: the same resolved budgets as getBudgets
// (so the totals equal the Overview widget) plus suggestions and the
// categories that can still take a budget.
export const getBudgetsView = cache(async (month: MonthKey, today: string): Promise<BudgetsView> => {
  const userId = await getFinanceUserId();
  return getBudgetsViewForUser(db, userId, month, today);
});

// Confirm-mode recurring items due as of `today` (missed months included),
// and how many rules the user has.
export const getDueRecurring = cache(async (today: string): Promise<DueRecurring> => {
  const userId = await getFinanceUserId();
  return getDueRecurringForUser(db, userId, today);
});

// Posts what the user's auto-mode rules have come due since the last visit
// (spec 9 FT-RECUR-02). Lazy, idempotent and never fatal: a failure is logged
// and the page renders without it.
export async function runAutoRecurringForUser(userId: string, today: string): Promise<number> {
  try {
    return await generateAutoOccurrencesCore(userId, today);
  } catch (error) {
    console.error("[finance] auto recurring generation failed", error);
    return 0;
  }
}

export const runAutoRecurring = cache(async (today: string): Promise<number> => {
  return runAutoRecurringForUser(await getFinanceUserId(), today);
});

// The Recurring page: rules with status and next due date, what is due, what
// is coming in 30 days and the monthly commitment (spec 9 FT-RECUR-03).
export const getRecurringPage = cache(async (today: string): Promise<RecurringPage> => {
  const userId = await getFinanceUserId();
  return getRecurringPageForUser(db, userId, today);
});

// The month's latest `limit` transactions, newest first.
export const getRecentTransactions = cache(async (month: MonthKey, limit: number): Promise<TransactionListItem[]> => {
  const userId = await getFinanceUserId();
  return getRecentTransactionsForUser(db, userId, month, limit);
});

const USAGE_DAYS = 90;
const DESCRIPTION_SUGGESTIONS = 300;

// Everything the add / edit transaction dialog offers, loaded once per request
// for the whole finance layout: the user's accounts and categories (archived
// ones flagged), how often each category was used in the last 90 days, and
// recent descriptions for the autocomplete.
export async function getTransactionFormDataForUser(userId: string, today: string): Promise<TransactionFormData> {
  const [accounts, categories, settings, usage, descriptions, recent, budgets] = await Promise.all([
    getFinanceAccountsForUser(userId),
    db.query.financeCategories.findMany({
      where: eq(financeCategories.userId, userId),
      orderBy: [asc(financeCategories.sortOrder), asc(financeCategories.name)],
    }),
    getFinanceSettingsForUser(userId),
    getCategoryUsageForUser(db, userId, addDaysIso(today, -USAGE_DAYS)),
    getRecentDescriptionsForUser(db, userId, DESCRIPTION_SUGGESTIONS),
    // A few extra so archived categories can be dropped and 6 still remain.
    getRecentCombosForUser(db, userId, addDaysIso(today, -RECENT_DAYS), RECENT_LIMIT * 3),
    getBudgetsForUser(db, userId, currentMonth(today)),
  ]);
  const formCategories = categories.map((category) => ({
    id: category.id,
    kind: category.kind as "income" | "expense",
    parentId: category.parentId,
    name: category.name,
    icon: category.icon,
    archived: category.archivedAt !== null,
  }));
  return {
    accounts: accounts.map((account) => ({ id: account.id, name: account.name, archived: account.archivedAt !== null })),
    categories: formCategories,
    usage,
    descriptions,
    recent: usableRecent(recent, formCategories).slice(0, RECENT_LIMIT),
    defaultAccountId: settings?.defaultAccountId ?? null,
    budgets: {
      month: currentMonth(today),
      byCategory: Object.fromEntries(
        budgets.budgets.map((budget) => [
          budget.categoryId,
          { budgetMinor: budget.budgetMinor, spentMinor: budget.spentMinor },
        ]),
      ),
    },
  };
}

export const getTransactionFormData = cache(async (today: string): Promise<TransactionFormData> => {
  return getTransactionFormDataForUser(await getFinanceUserId(), today);
});

// Whether any budget is over 100% this month, for the rail and dock dot. Never
// throws: a failed read just shows no dot.
export const getHasOverBudget = cache(async (today: string): Promise<boolean> => {
  try {
    return hasOverBudget((await getBudgets(currentMonth(today))).budgets);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[finance] over-budget flag failed", error);
    return false;
  }
});

// The Transactions page: the first page of rows matching the filters, and the
// totals over all of them.
export async function getTransactionsPage(
  filters: TransactionFilters,
  cursor?: TransactionCursor | null,
): Promise<TransactionPage> {
  const userId = await getFinanceUserId();
  return getTransactionsForUser(db, userId, filters, cursor);
}

export async function getTransactionTotals(filters: TransactionFilters): Promise<TransactionTotals> {
  const userId = await getFinanceUserId();
  return getTransactionTotalsForUser(db, userId, filters);
}

// A statement lists the whole month in one go (no paging): a month holds a few
// hundred rows at most. Newest first, like the Transactions page; an account
// scopes it to rows on either side of that account.
const STATEMENT_ROW_LIMIT = 10_000;

export async function getMonthStatementRows(month: MonthKey, accountId: string | null): Promise<TransactionRow[]> {
  return getMonthStatementRowsForUser(await getFinanceUserId(), month, accountId);
}

export async function getMonthStatementRowsForUser(
  userId: string,
  month: MonthKey,
  accountId: string | null,
): Promise<TransactionRow[]> {
  const { from, to } = monthBounds(month);
  const { rows } = await getTransactionsForUser(
    db,
    userId,
    { from, to, month, isCustomRange: false, isAllTime: false, kinds: [], accountIds: accountId ? [accountId] : [], categoryIds: [], q: "" },
    null,
    STATEMENT_ROW_LIMIT,
  );
  return rows;
}

// What makes up the carried-forward figure of `month` (FT-MONTH-03): the
// previous month's equation, per-account shares, opening balances that begin
// here and the previous month's adjustments. Null for a month outside history.
export async function getCarryForwardExplanation(month: MonthKey, today: string): Promise<CarryForwardExplanation | null> {
  return getCarryForwardExplanationForUser(await getFinanceUserId(), month, today);
}

export async function getCarryForwardExplanationForUser(
  userId: string,
  month: MonthKey,
  today: string,
): Promise<CarryForwardExplanation | null> {
  const start = await getLedgerStartForUser(userId);
  if (!start || compareMonths(month, start) < 0 || compareMonths(month, currentMonth(today)) > 0) return null;

  const previousMonth = compareMonths(month, start) === 0 ? null : addMonths(month, -1);
  const [ledger, accounts, adjustmentRows] = await Promise.all([
    getLedgerForUserRange(userId, { from: previousMonth ?? month, to: month }, today),
    getLedgerAccounts(db, userId),
    previousMonth
      ? (() => {
          const { from, to } = monthBounds(previousMonth);
          return getTransactionsForUser(
            db,
            userId,
            { from, to, month: previousMonth, isCustomRange: false, isAllTime: false, kinds: ["adjustment"], accountIds: [], categoryIds: [], q: "" },
            null,
            500,
          ).then((page) => page.rows);
        })()
      : Promise.resolve([]),
  ]);

  const last = ledger.total.length - 1;
  const accountOpenings: Record<string, number> = {};
  for (const [accountId, months] of Object.entries(ledger.byAccount)) accountOpenings[accountId] = months[last].opening;

  return explainCarryForward({
    month,
    previous: previousMonth ? ledger.total[0] : null,
    current: ledger.total[last],
    accountOpenings,
    accounts: accounts.map((account) => ({
      id: account.accountId,
      name: account.name,
      archived: account.archived,
      openingMonth: account.openingMonth,
      openingDate: account.openingDate,
      openingBalanceMinor: account.openingBalanceMinor,
    })),
    adjustments: adjustmentRows
      .map((row) => ({ date: row.occurredOn, amountMinor: row.amountMinor, accountName: row.accountName }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  });
}

// ---------------------------------------------------------------------------
// The Reports page (spec 10)
// ---------------------------------------------------------------------------

export type ReportData = {
  range: ReportRange;
  resolved: ResolvedRange;
  kpis: ReportKpis;
  // The total chain over the range, oldest first, gap months included.
  months: LedgerMonth[];
  points: MonthlyPoint[];
  // Per account, for the balance chart (just the one account when filtered).
  byAccount: Record<string, LedgerMonth[]>;
  categorySums: CategoryMonthSum[];
  categories: CategoryInfo[];
  adjustments: AdjustmentRow[];
  topSpends: TransactionRow[];
};

export const TOP_SPENDS_LIMIT = 10;

// Everything the Reports page draws, in one Promise.all after the range is
// known: the ledger over the range, the category totals per month and the top
// spends. Null when the user has no history yet.
export async function getReportDataForUser(
  userId: string,
  range: ReportRange,
  accountId: string | null,
  today: string,
): Promise<ReportData | null> {
    const thisMonth = currentMonth(today);
    const resolved = resolveReportRange(range, thisMonth, await getLedgerStartForUser(userId));
    if (!resolved) return null;
    const accountIds = accountId ? [accountId] : undefined;
    const request = { from: resolved.from, to: resolved.to, accountIds };
    const [ledger, categorySums, categories, adjustments, topSpends] = await Promise.all([
      getLedgerForUserRange(userId, request, today),
      getCategoryMonthSumsForUser(db, userId, request),
      getCategoryInfosForUser(db, userId),
      getAdjustmentsForUser(db, userId, request),
      getTopExpensesForUser(
        db,
        userId,
        { from: monthBounds(resolved.from).from, to: monthBounds(resolved.to).to, accountIds },
        TOP_SPENDS_LIMIT,
      ),
    ]);
    return {
      range,
      resolved,
      kpis: buildKpis(ledger.total),
      months: ledger.total,
      points: buildMonthlyPoints(ledger.total),
      byAccount: ledger.byAccount,
      categorySums,
      categories,
      adjustments,
      topSpends,
    };
}

export const getReportData = cache(
  async (range: ReportRange, accountId: string | null, today: string): Promise<ReportData | null> => {
    return getReportDataForUser(await getFinanceUserId(), range, accountId, today);
  },
);

// ---------------------------------------------------------------------------
// Loaders for the /api/v1 routes: the same reads as above, for a user the
// route already knows. They live here so routes never touch the connection.
// ---------------------------------------------------------------------------

export function loadTransactionsPage(userId: string, filters: TransactionFilters, cursor: TransactionCursor | null) {
  return getTransactionsForUser(db, userId, filters, cursor);
}

export function loadTransactionTotals(userId: string, filters: TransactionFilters) {
  return getTransactionTotalsForUser(db, userId, filters);
}

export function loadCategoryTree(userId: string, since: string) {
  return getCategoryNodes(db, userId, since);
}

export function loadRecurringPage(userId: string, today: string) {
  return getRecurringPageForUser(db, userId, today);
}

export function loadDueRecurring(userId: string, today: string) {
  return getDueRecurringForUser(db, userId, today);
}

export function loadAccountBalances(userId: string, asOf: string) {
  return getAccountBalancesForUser(db, userId, asOf);
}

export function loadBudgets(userId: string, month: MonthKey) {
  return getBudgetsForUser(db, userId, month);
}

export function loadBudgetsView(userId: string, month: MonthKey, today: string) {
  return getBudgetsViewForUser(db, userId, month, today);
}

export function loadRecentTransactions(userId: string, month: MonthKey, limit: number) {
  return getRecentTransactionsForUser(db, userId, month, limit);
}

// The category's budget and spend this month, read before an expense is saved
// so the warning is about that save. Null when it has no budget; a failed read
// never blocks the save.
export async function loadBudgetStanding(userId: string, month: MonthKey, categoryId: string) {
  try {
    const { budgets } = await loadBudgets(userId, month);
    const found = budgets.find((budget) => budget.categoryId === categoryId);
    return found ? { name: found.name, budgetMinor: found.budgetMinor, spentMinor: found.spentMinor } : null;
  } catch (error) {
    console.error("[finance] budget standing failed", error);
    return null;
  }
}

// Post every confirm-mode item due as of `today` at its rule's usual amount.
// One that fails stays due and is counted in `failed`.
export async function postAllDueForUser(userId: string, today: string) {
  const due = await loadDueRecurring(userId, today);
  let posted = 0;
  let failed = 0;
  for (const item of due.items) {
    try {
      await postOccurrenceCore(userId, { ruleId: item.ruleId, month: item.month }, today);
      posted += 1;
    } catch {
      failed += 1;
    }
  }
  return { posted, failed };
}
