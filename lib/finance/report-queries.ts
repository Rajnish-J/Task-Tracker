// SQL for the Reports page (spec 10). User-scoped and explicit about the user
// id, like ledger-queries. Spend and income here are expense and income rows
// only: transfers and adjustments never appear.

import { and, between, eq, inArray, sql, type SQL } from "drizzle-orm";

import { financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { toMinor } from "@/lib/finance/money";
import { userCipher } from "@/lib/security/cipher";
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

  const [rows, cipher] = await Promise.all([
    executor
      .select({
        occurredOn: t.occurredOn,
        kind: t.kind,
        categoryId: t.categoryId,
        subcategoryId: t.subcategoryId,
        amountMinor: t.amountMinor,
        amountMinorEnc: t.amountMinorEnc,
      })
      .from(t)
      .where(and(...conditions)),
    userCipher(userId),
  ]);

  // Amounts are encrypted: group and sum here rather than in SQL (AND-SEC-03).
  const sums = new Map<string, CategoryMonthSum>();
  for (const row of rows) {
    const month = row.occurredOn.slice(0, 7) as MonthKey;
    const key = `${month}|${row.kind}|${row.categoryId}|${row.subcategoryId}`;
    const amount = toMinor(cipher.openNumber("FinanceTransaction", "amountMinor", row.amountMinorEnc, row.amountMinor));
    const entry = sums.get(key);
    if (entry) entry.amountMinor += amount;
    else {
      sums.set(key, {
        month,
        kind: row.kind as "income" | "expense",
        categoryId: row.categoryId,
        subcategoryId: row.subcategoryId,
        amountMinor: amount,
      });
    }
  }
  return [...sums.values()];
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
    .select({ id: t.id, accountId: t.accountId, occurredOn: t.occurredOn, amountMinor: t.amountMinor, amountMinorEnc: t.amountMinorEnc })
    .from(t)
    .where(and(...conditions))
    .orderBy(t.occurredOn, t.id);
  const cipher = await userCipher(userId);
  return rows.map(({ amountMinorEnc, ...row }) => ({
    ...row,
    amountMinor: toMinor(cipher.openNumber("FinanceTransaction", "amountMinor", amountMinorEnc, row.amountMinor)),
  }));
}
