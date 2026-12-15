// SQL for the Reports page (spec 10). User-scoped and explicit about the user
// id, like ledger-queries. Spend and income here are expense and income rows
// only: transfers and adjustments never appear.

import { and, between, eq, inArray, sql, type SQL } from "drizzle-orm";

import { financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { toMinor } from "@/lib/finance/money";
import { monthBounds, type MonthKey } from "@/lib/finance/month";
import type { CategoryInfo, CategoryMonthSum } from "@/lib/finance/reports";

const t = financeTransactions;

export type ReportRangeQuery = { from: MonthKey; to: MonthKey; accountIds?: readonly string[] };

// Income and expense per month, kind, category and subcategory over the range.
export async function getCategoryMonthSumsForUser(
  executor: LedgerExecutor,
  userId: string,
  { from, to, accountIds }: ReportRangeQuery,
): Promise<CategoryMonthSum[]> {
  const conditions: (SQL | undefined)[] = [
    eq(t.userId, userId),
    inArray(t.kind, ["income", "expense"]),
    between(t.occurredOn, monthBounds(from).from, monthBounds(to).to),
  ];
  if (accountIds) conditions.push(accountIds.length > 0 ? inArray(t.accountId, [...accountIds]) : sql`false`);

  const month = sql<string>`to_char(date_trunc('month', ${t.occurredOn}), 'YYYY-MM')`;
  const rows = await executor
    .select({
      month,
      kind: t.kind,
      categoryId: t.categoryId,
      subcategoryId: t.subcategoryId,
      amountMinor: sql<string | null>`sum(${t.amountMinor})`,
    })
    .from(t)
    .where(and(...conditions))
    .groupBy(month, t.kind, t.categoryId, t.subcategoryId);

  return rows.map((row) => ({
    month: row.month as MonthKey,
    kind: row.kind as "income" | "expense",
    categoryId: row.categoryId,
    subcategoryId: row.subcategoryId,
    amountMinor: toMinor(row.amountMinor),
  }));
}

// Every category the user has, archived ones included: historical ranges still
// show them.
export async function getCategoryInfosForUser(executor: LedgerExecutor, userId: string): Promise<CategoryInfo[]> {
  const rows = await executor
    .select({
      id: financeCategories.id,
      kind: financeCategories.kind,
      parentId: financeCategories.parentId,
      name: financeCategories.name,
      icon: financeCategories.icon,
      archivedAt: financeCategories.archivedAt,
    })
    .from(financeCategories)
    .where(eq(financeCategories.userId, userId));
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as "income" | "expense",
    parentId: row.parentId,
    name: row.name,
    icon: row.icon,
    archived: row.archivedAt !== null,
  }));
}

export type AdjustmentRow = { id: string; accountId: string; occurredOn: string; amountMinor: number };

// Balance adjustments in the range (signed), oldest first: the points the
// balance chart marks and explains.
export async function getAdjustmentsForUser(
  executor: LedgerExecutor,
  userId: string,
  { from, to, accountIds }: ReportRangeQuery,
): Promise<AdjustmentRow[]> {
  const conditions: (SQL | undefined)[] = [
    eq(t.userId, userId),
    eq(t.kind, "adjustment"),
    between(t.occurredOn, monthBounds(from).from, monthBounds(to).to),
  ];
  if (accountIds) conditions.push(accountIds.length > 0 ? inArray(t.accountId, [...accountIds]) : sql`false`);
  const rows = await executor
    .select({ id: t.id, accountId: t.accountId, occurredOn: t.occurredOn, amountMinor: t.amountMinor })
    .from(t)
    .where(and(...conditions))
    .orderBy(t.occurredOn, t.id);
  return rows.map((row) => ({ ...row, amountMinor: toMinor(row.amountMinor) }));
}
