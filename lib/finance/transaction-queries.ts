// SQL for transaction lists. User-scoped and explicit about the user id, like
// ledger-queries. Spec 5's Transactions page adds its filtered list here.

import { and, between, desc, eq, sql } from "drizzle-orm";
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
