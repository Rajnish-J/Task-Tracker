// View-models for the Reports page (spec 10). Pure and framework-free: the
// ledger's total months and the category sums come in, chart-ready figures go
// out. No React or database imports.
//
// Income and spend exclude transfers and adjustments (the ledger already keeps
// them apart: LedgerMonth.income / .expense are income and expense rows only).
// Balance figures include everything.

import { REPORT_RANGE_VALUES, type ReportRange } from "@/lib/finance/constants";
import { summarise, type LedgerMonth, type MonthSummary } from "@/lib/finance/ledger";
import { addMonths, compareMonths, monthName, monthYear, toMonthKey, type MonthKey } from "@/lib/finance/month";

// Sections of the page, in order. Each gets an anchor (`#income-expense`, …)
// and a jump link under the filters.
export const REPORT_SECTIONS = [
  { id: "income-expense", label: "Income vs expense" },
  { id: "balance", label: "Balance" },
  { id: "categories", label: "Categories" },
  { id: "top-spends", label: "Top spends" },
] as const;

export const DEFAULT_REPORT_RANGE: ReportRange = "12m";

// `?range=` → a known range. Anything else (missing, repeated, unknown) is the
// default, so the page canonicalises a bad URL instead of failing.
export function parseReportRange(raw: string | readonly string[] | undefined): ReportRange {
  const value = Array.isArray(raw) ? raw[0] : (raw as string | undefined);
  return (REPORT_RANGE_VALUES as readonly string[]).includes(value ?? "")
    ? (value as ReportRange)
    : DEFAULT_REPORT_RANGE;
}

// True when `raw` is already the canonical form of `range` (so no redirect).
export function isCanonicalRange(raw: string | readonly string[] | undefined, range: ReportRange): boolean {
  if (raw === undefined) return range === DEFAULT_REPORT_RANGE;
  return !Array.isArray(raw) && raw === range;
}

// The first month a range asks for. The current month counts as one of the N.
// `all` has no requested start: it begins where history does.
export function rangeStart(range: ReportRange, thisMonth: MonthKey): MonthKey | null {
  switch (range) {
    case "3m":
      return addMonths(thisMonth, -2);
    case "6m":
      return addMonths(thisMonth, -5);
    case "12m":
      return addMonths(thisMonth, -11);
    case "ytd":
      return toMonthKey(monthYear(thisMonth).year, 1);
    case "all":
      return null;
  }
}

export type ResolvedRange = {
  from: MonthKey;
  to: MonthKey;
  // The range reaches back further than history: it starts at the first month.
  startsAtHistory: boolean;
};

// The months to report on, or null when there is no history yet.
export function resolveReportRange(
  range: ReportRange,
  thisMonth: MonthKey,
  historyStart: MonthKey | null,
): ResolvedRange | null {
  if (historyStart === null || compareMonths(historyStart, thisMonth) > 0) return null;
  const wanted = rangeStart(range, thisMonth);
  if (wanted === null) return { from: historyStart, to: thisMonth, startsAtHistory: false };
  if (compareMonths(wanted, historyStart) < 0) return { from: historyStart, to: thisMonth, startsAtHistory: true };
  return { from: wanted, to: thisMonth, startsAtHistory: false };
}

// ---------------------------------------------------------------------------
// KPIs
// ---------------------------------------------------------------------------

export type ReportKpis = {
  incomeMinor: number;
  spentMinor: number;
  // Income − spent.
  netMinor: number;
  // net / income as a fraction; null when there was no income.
  savingsRate: number | null;
  // Spent over every month in the range, gap months counted as zero.
  averageMonthlySpendMinor: number;
  months: number;
  // The closing balance of the last month: today's balance.
  balanceMinor: number;
};

export function buildKpis(months: readonly LedgerMonth[]): ReportKpis {
  let income = 0;
  let spent = 0;
  for (const month of months) {
    income += month.income;
    spent += month.expense;
  }
  const net = income - spent;
  return {
    incomeMinor: income,
    spentMinor: spent,
    netMinor: net,
    savingsRate: income > 0 ? net / income : null,
    averageMonthlySpendMinor: months.length > 0 ? Math.round(spent / months.length) : 0,
    months: months.length,
    balanceMinor: months.length > 0 ? months[months.length - 1].closing : 0,
  };
}

// The Months page's figures for the range: what the KPIs must add up to.
export function summariseRange(months: readonly LedgerMonth[]): MonthSummary[] {
  return months.map(summarise);
}

// ---------------------------------------------------------------------------
// Chart series
// ---------------------------------------------------------------------------

// One month of the income-vs-expense chart. Gap months are zeroes, never
// missing, so the x-axis keeps every month.
export type MonthlyPoint = {
  month: MonthKey;
  income: number;
  spent: number;
  net: number;
  savingsRate: number | null;
  // Carried forward into the next month.
  closing: number;
  isGap: boolean;
  isInProgress: boolean;
};

export function buildMonthlyPoints(months: readonly LedgerMonth[]): MonthlyPoint[] {
  return months.map((month) => {
    const net = month.income - month.expense;
    return {
      month: month.month,
      income: month.income,
      spent: month.expense,
      net,
      savingsRate: month.income > 0 ? net / month.income : null,
      closing: month.closing,
      isGap: month.isGap,
      isInProgress: month.isInProgress,
    };
  });
}

// ---------------------------------------------------------------------------
// Category inputs (rolled up for the charts in FT-REPORT-04)
// ---------------------------------------------------------------------------

export type CategoryInfo = {
  id: string;
  kind: "income" | "expense";
  parentId: string | null;
  name: string;
  icon: string | null;
  archived: boolean;
};

// Income or expense of one month under one category and subcategory. Both are
// null for a row with no category.
export type CategoryMonthSum = {
  month: MonthKey;
  kind: "income" | "expense";
  categoryId: string | null;
  subcategoryId: string | null;
  amountMinor: number;
};

// "Mar 26": short enough for a crowded axis, with the year so a long range
// stays readable.
export function shortMonthLabel(month: MonthKey): string {
  const { year, month: monthNumber } = monthYear(month);
  return `${monthName(monthNumber)} ${String(year).slice(2)}`;
}

// ---------------------------------------------------------------------------
// Balance over time (FT-REPORT-03)
// ---------------------------------------------------------------------------

export type BalanceAdjustment = { accountId: string; occurredOn: string; amountMinor: number };

export type BalanceSeries = { key: string; accountId: string; name: string };

// One month of the balance chart: the total closing balance, each account's
// (under its series key) and the adjustments made in the month.
export type BalancePoint = {
  month: MonthKey;
  total: number;
  adjustments: BalanceAdjustment[];
  [seriesKey: string]: number | string | BalanceAdjustment[];
};

// Closing balances per month, total and per account. The last point equals the
// ledger's current balance. Series keys are `acc0`, `acc1`, … so they are safe
// as chart keys and CSS variables.
export function buildBalancePoints(
  total: readonly LedgerMonth[],
  byAccount: Readonly<Record<string, readonly LedgerMonth[]>>,
  accounts: readonly { id: string; name: string }[],
  adjustments: readonly BalanceAdjustment[],
): { points: BalancePoint[]; series: BalanceSeries[] } {
  const series = accounts
    .filter((account) => byAccount[account.id])
    .map((account, index) => ({ key: `acc${index}`, accountId: account.id, name: account.name }));
  const points = total.map((month, index) => {
    const point: BalancePoint = {
      month: month.month,
      total: month.closing,
      adjustments: adjustments.filter((a) => a.occurredOn.slice(0, 7) === month.month),
    };
    for (const entry of series) point[entry.key] = byAccount[entry.accountId][index]?.closing ?? 0;
    return point;
  });
  return { points, series };
}
