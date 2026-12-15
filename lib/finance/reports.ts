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

// ---------------------------------------------------------------------------
// Category breakdown and trend (FT-REPORT-04)
// ---------------------------------------------------------------------------

export type CategoryKind = "income" | "expense";

export const BREAKDOWN_TOP = 8;
export const TREND_TOP = 5;
export const UNCATEGORISED = "Uncategorised";

export type SubcategoryRow = { id: string | null; name: string; archived: boolean; totalMinor: number };

export type BreakdownRow = {
  // null for "Uncategorised" and the "Other categories" bucket.
  id: string | null;
  name: string;
  icon: string | null;
  archived: boolean;
  totalMinor: number;
  // Of the kind's total, 0–1.
  share: number;
  children: SubcategoryRow[];
  // Set on the "Other categories" bucket: how many categories it folds in.
  otherCount?: number;
};

export type CategoryBreakdown = { totalMinor: number; rows: BreakdownRow[] };

// The top-level category a sum belongs to. A sum filed straight under a
// subcategory (should not happen) is lifted to its parent.
function topLevel(
  sum: CategoryMonthSum,
  byId: ReadonlyMap<string, CategoryInfo>,
): { id: string | null; sub: string | null } {
  const category = sum.categoryId ? byId.get(sum.categoryId) : undefined;
  if (category?.parentId) return { id: category.parentId, sub: category.id };
  return { id: sum.categoryId, sub: sum.subcategoryId };
}

type Rolled = {
  id: string | null;
  totalMinor: number;
  perMonth: Map<MonthKey, number>;
  subs: Map<string | null, number>;
};

function rollUp(sums: readonly CategoryMonthSum[], categories: readonly CategoryInfo[], kind: CategoryKind) {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const rolled = new Map<string | null, Rolled>();
  let total = 0;
  for (const sum of sums) {
    if (sum.kind !== kind) continue;
    const { id, sub } = topLevel(sum, byId);
    let entry = rolled.get(id);
    if (!entry) {
      entry = { id, totalMinor: 0, perMonth: new Map(), subs: new Map() };
      rolled.set(id, entry);
    }
    entry.totalMinor += sum.amountMinor;
    entry.perMonth.set(sum.month, (entry.perMonth.get(sum.month) ?? 0) + sum.amountMinor);
    entry.subs.set(sub, (entry.subs.get(sub) ?? 0) + sum.amountMinor);
    total += sum.amountMinor;
  }
  const ordered = [...rolled.values()].sort(
    (a, b) => b.totalMinor - a.totalMinor || (a.id ?? "").localeCompare(b.id ?? ""),
  );
  return { byId, ordered, total };
}

// Spend (or income) per category over the range, largest first: the top 8 and
// one "Other categories" bucket for the rest, so the rows always add up to the
// total. Archived categories stay in (their history is real) and are flagged.
export function buildCategoryBreakdown(
  sums: readonly CategoryMonthSum[],
  categories: readonly CategoryInfo[],
  kind: CategoryKind,
  top = BREAKDOWN_TOP,
): CategoryBreakdown {
  const { byId, ordered, total } = rollUp(sums, categories, kind);
  const share = (amount: number) => (total > 0 ? amount / total : 0);

  const toRow = (entry: Rolled): BreakdownRow => {
    const info = entry.id ? byId.get(entry.id) : undefined;
    const children: SubcategoryRow[] = [...entry.subs.entries()]
      .filter(([id]) => id !== null)
      .map(([id, totalMinor]) => {
        const sub = byId.get(id as string);
        return { id, name: sub?.name ?? "Unknown", archived: sub?.archived ?? false, totalMinor };
      })
      .sort((a, b) => b.totalMinor - a.totalMinor || a.name.localeCompare(b.name));
    const direct = entry.subs.get(null) ?? 0;
    if (direct > 0 && children.length > 0) {
      children.push({ id: null, name: "No subcategory", archived: false, totalMinor: direct });
    }
    return {
      id: entry.id,
      name: info?.name ?? (entry.id ? "Unknown" : UNCATEGORISED),
      icon: info?.icon ?? null,
      archived: info?.archived ?? false,
      totalMinor: entry.totalMinor,
      share: share(entry.totalMinor),
      children,
    };
  };

  const shown = ordered.slice(0, top).map(toRow);
  const rest = ordered.slice(top);
  if (rest.length > 0) {
    const totalMinor = rest.reduce((sum, entry) => sum + entry.totalMinor, 0);
    shown.push({
      id: null,
      name: "Other categories",
      icon: null,
      archived: false,
      totalMinor,
      share: share(totalMinor),
      children: [],
      otherCount: rest.length,
    });
  }
  return { totalMinor: total, rows: shown };
}

export type TrendSeries = { key: string; id: string | null; name: string; archived: boolean };

// A month of the trend: each top category's amount under its series key, the
// rest under `other`, and the month's `total`.
export type TrendPoint = { month: MonthKey; other: number; total: number; [seriesKey: string]: number | string };

export type CategoryTrend = { series: TrendSeries[]; points: TrendPoint[] };

// The top 5 categories (by total over the range) per month. Every month of the
// range is a point, gap months included, and each point's parts add up to the
// month's total.
export function buildCategoryTrend(
  sums: readonly CategoryMonthSum[],
  categories: readonly CategoryInfo[],
  kind: CategoryKind,
  months: readonly MonthKey[],
  top = TREND_TOP,
): CategoryTrend {
  const { byId, ordered } = rollUp(sums, categories, kind);
  const picked = ordered.slice(0, top);
  const series: TrendSeries[] = picked.map((entry, index) => {
    const info = entry.id ? byId.get(entry.id) : undefined;
    return {
      key: `cat${index}`,
      id: entry.id,
      name: info?.name ?? (entry.id ? "Unknown" : UNCATEGORISED),
      archived: info?.archived ?? false,
    };
  });
  const points = months.map((month) => {
    const point: TrendPoint = { month, other: 0, total: 0 };
    let named = 0;
    picked.forEach((entry, index) => {
      const amount = entry.perMonth.get(month) ?? 0;
      point[series[index].key] = amount;
      named += amount;
    });
    for (const entry of ordered) point.total += entry.perMonth.get(month) ?? 0;
    point.other = point.total - named;
    return point;
  });
  return { series, points };
}

// ---------------------------------------------------------------------------
// This month vs the past (FT-REPORT-05)
// ---------------------------------------------------------------------------

export type ComparisonRow = {
  id: string | null;
  name: string;
  archived: boolean;
  // The current month so far.
  currentMinor: number;
  // The monthly average over the earlier months of the range.
  averageMinor: number;
  // (current − average) / average; null when the average is zero (a new
  // category this month).
  deltaPct: number | null;
};

export type MonthComparison = { month: MonthKey; baselineMonths: number; rows: ComparisonRow[] };

export const COMPARISON_LIMIT = 10;

// Per spending category, the last month of `months` against the average of the
// months before it. Null with fewer than 2 months, where there is nothing to
// compare with.
export function buildMonthComparison(
  sums: readonly CategoryMonthSum[],
  categories: readonly CategoryInfo[],
  months: readonly MonthKey[],
  limit = COMPARISON_LIMIT,
): MonthComparison | null {
  if (months.length < 2) return null;
  const current = months[months.length - 1];
  const baselineMonths = months.length - 1;
  const { byId, ordered } = rollUp(sums, categories, "expense");

  const rows: ComparisonRow[] = [];
  for (const entry of ordered) {
    const currentMinor = entry.perMonth.get(current) ?? 0;
    const earlier = entry.totalMinor - currentMinor;
    const averageMinor = Math.round(earlier / baselineMonths);
    if (currentMinor === 0 && averageMinor === 0) continue;
    const info = entry.id ? byId.get(entry.id) : undefined;
    rows.push({
      id: entry.id,
      name: info?.name ?? (entry.id ? "Unknown" : UNCATEGORISED),
      archived: info?.archived ?? false,
      currentMinor,
      averageMinor,
      deltaPct: averageMinor > 0 ? (currentMinor - averageMinor) / averageMinor : null,
    });
  }
  rows.sort(
    (a, b) =>
      Math.max(b.currentMinor, b.averageMinor) - Math.max(a.currentMinor, a.averageMinor) ||
      a.name.localeCompare(b.name),
  );
  return { month: current, baselineMonths, rows: rows.slice(0, limit) };
}
