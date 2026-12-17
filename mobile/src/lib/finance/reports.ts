import type { ReportRange } from "@/lib/finance/constants";
import { buildBalancePoints, buildCategoryBreakdown, buildCategoryTrend, shortMonthLabel, type CategoryKind } from "@/lib/finance/reports";
import { formatMoney } from "@/lib/finance/money";

import type { Point } from "~/lib/ui/chart-math";

import type { ReportData } from "./types";

export { buildCategoryBreakdown, buildCategoryTrend, buildBalancePoints, shortMonthLabel };
export type { CategoryKind, ReportRange };

export const compact = (n: number) => formatMoney(n, { compact: true });

// Chart series from the report's monthly points.
export const incomePoints = (d: ReportData): Point[] => d.points.map((p) => ({ label: shortMonthLabel(p.month), value: p.income }));
export const spentPoints = (d: ReportData): Point[] => d.points.map((p) => ({ label: shortMonthLabel(p.month), value: p.spent }));
export const closingPoints = (d: ReportData): Point[] => d.points.map((p) => ({ label: shortMonthLabel(p.month), value: p.closing }));

// "32% saved" / "No income".
export const savingsText = (rate: number | null): string => (rate === null ? "No income" : `${Math.round(rate * 100)}% saved`);

export type BreakdownSlice = { label: string; value: number };
export function breakdownSlices(d: ReportData, kind: CategoryKind): { slices: BreakdownSlice[]; total: number; rows: ReturnType<typeof buildCategoryBreakdown>["rows"] } {
  const b = buildCategoryBreakdown(d.categorySums, d.categories, kind);
  return { slices: b.rows.map((r) => ({ label: r.name, value: r.totalMinor })), total: b.totalMinor, rows: b.rows };
}
