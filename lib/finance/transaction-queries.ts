// SQL for transaction lists. User-scoped and explicit about the user id, like
// ledger-queries. Spec 5's Transactions page adds its filtered list here.

import { and, between, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { financeAccounts, financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import type { TransactionKind } from "@/lib/finance/constants";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { toMinor } from "@/lib/finance/money";
import { monthBounds, type MonthKey } from "@/lib/finance/month";

const t = financeTransactions;
const toAccount = alias(financeAccounts, "toAccount");

export type TransactionListItem = {
  id: string;
  kind: TransactionKind;
  // Signed for adjustments, > 0 otherwise.
  amountMinor: number;
  occurredOn: string;
  description: string | null;
  accountName: string;
  toAccountName: string | null;
  categoryName: string | null;
  categoryIcon: string | null;
};

// The month's latest transactions: newest day first, then by time of day
// when known, then by when they were entered.
export async function getRecentTransactionsForUser(
  executor: LedgerExecutor,
  userId: string,
  month: MonthKey,
  limit: number,
): Promise<TransactionListItem[]> {
  const { from, to } = monthBounds(month);
  const rows = await executor
    .select({
      id: t.id,
      kind: t.kind,
      amountMinor: t.amountMinor,
      occurredOn: t.occurredOn,
      description: t.description,
      accountName: financeAccounts.name,
      toAccountName: toAccount.name,
      categoryName: financeCategories.name,
      categoryIcon: financeCategories.icon,
    })
    .from(t)
    .innerJoin(financeAccounts, eq(financeAccounts.id, t.accountId))
    .leftJoin(toAccount, eq(toAccount.id, t.toAccountId))
    .leftJoin(financeCategories, eq(financeCategories.id, t.categoryId))
    .where(and(eq(t.userId, userId), between(t.occurredOn, from, to)))
    .orderBy(desc(t.occurredOn), sql`${t.occurredAt} desc nulls last`, desc(t.createdAt), desc(t.id))
    .limit(limit);
  return rows.map((row) => ({ ...row, kind: row.kind as TransactionKind, amountMinor: toMinor(row.amountMinor) }));
}

// How many income / expense rows each category (and subcategory, counted
// towards itself) got since `since`, for ordering the add dialog's chips.
export async function getCategoryUsageForUser(
  executor: LedgerExecutor,
  userId: string,
  since: string,
): Promise<Record<string, number>> {
  const rows = await executor
    .select({ categoryId: t.categoryId, count: sql<number>`count(*)::int` })
    .from(t)
    .where(and(eq(t.userId, userId), gte(t.occurredOn, since), isNotNull(t.categoryId)))
    .groupBy(t.categoryId);
  const usage: Record<string, number> = {};
  for (const row of rows) if (row.categoryId) usage[row.categoryId] = row.count;
  return usage;
}

// The user's latest distinct (category, description) pairs, newest first, for
// the description autocomplete.
export async function getRecentDescriptionsForUser(
  executor: LedgerExecutor,
  userId: string,
  limit: number,
): Promise<{ categoryId: string | null; description: string }[]> {
  const rows = await executor
    .select({
      categoryId: t.categoryId,
      description: t.description,
      lastOn: sql<string>`max(${t.occurredOn})`,
    })
    .from(t)
    .where(and(eq(t.userId, userId), isNotNull(t.description), sql`${t.description} <> ''`))
    .groupBy(t.categoryId, t.description)
    .orderBy(sql`max(${t.occurredOn}) desc`)
    .limit(limit);
  return rows.flatMap((row) => (row.description ? [{ categoryId: row.categoryId, description: row.description }] : []));
}
