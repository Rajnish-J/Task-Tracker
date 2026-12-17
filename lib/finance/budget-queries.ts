// SQL for budgets (spec 8 FT-BUDGET-01, read side). Takes the user id
// explicitly and filters by it, like lib/finance/ledger-queries.ts, so the
// cache()d loaders, future mutations and scripts share it.

import { and, between, eq, isNull, or } from "drizzle-orm";

import { financeBudgets, financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import {
  BUDGET_SUGGESTION_MONTHS,
  buildBudgetsView,
  resolveBudgets,
  type BudgetCategory,
  type BudgetsView,
  type BudgetRow,
  type ResolvedBudgets,
} from "@/lib/finance/budgets";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { toMinor } from "@/lib/finance/money";
import { userCipher } from "@/lib/security/cipher";
import { addMonths, monthBounds, type MonthKey } from "@/lib/finance/month";

// The default budgets and this month's overrides.
export async function getBudgetRows(executor: LedgerExecutor, userId: string, month: MonthKey): Promise<BudgetRow[]> {
  const rows = await executor
    .select({
      categoryId: financeBudgets.categoryId,
      month: financeBudgets.month,
      amountMinor: financeBudgets.amountMinor,
      amountMinorEnc: financeBudgets.amountMinorEnc,
    })
    .from(financeBudgets)
    .where(
      and(
        eq(financeBudgets.userId, userId),
        or(isNull(financeBudgets.month), eq(financeBudgets.month, `${month}-01`)),
      ),
    );
  const cipher = await userCipher(userId);
  return rows.map(({ amountMinorEnc, ...row }) => ({
    ...row,
    amountMinor: toMinor(cipher.openNumber("FinanceBudget", "amountMinor", amountMinorEnc, row.amountMinor)),
  }));
}

export async function getExpenseCategories(executor: LedgerExecutor, userId: string): Promise<BudgetCategory[]> {
  const rows = await executor
    .select({
      id: financeCategories.id,
      parentId: financeCategories.parentId,
      name: financeCategories.name,
      icon: financeCategories.icon,
      color: financeCategories.color,
      archivedAt: financeCategories.archivedAt,
    })
    .from(financeCategories)
    .where(and(eq(financeCategories.userId, userId), eq(financeCategories.kind, "expense")));
  return rows.map(({ archivedAt, ...row }) => ({ ...row, archived: archivedAt !== null }));
}

// Σ expense per category from the first day of `from` to the last of `to`.
// `categoryId` is the top-level category on every transaction (the
// subcategory has its own column), so subcategory spend is already included.
// Uses the (userId, categoryId, occurredOn) index.
export async function getExpenseByCategoryBetween(
  executor: LedgerExecutor,
  userId: string,
  from: MonthKey,
  to: MonthKey,
): Promise<Record<string, number>> {
  const t = financeTransactions;
  const [rows, cipher] = await Promise.all([
    executor
    .select({ categoryId: t.categoryId, amountMinor: t.amountMinor, amountMinorEnc: t.amountMinorEnc })
    .from(t)
    .where(
      and(
        eq(t.userId, userId),
        eq(t.kind, "expense"),
        between(t.occurredOn, monthBounds(from).from, monthBounds(to).to),
      ),
    ),
    userCipher(userId),
  ]);
  // Amounts are encrypted: sum here rather than in SQL (AND-SEC-03).
  const spend: Record<string, number> = {};
  for (const row of rows) {
    if (!row.categoryId) continue;
    const amount = toMinor(cipher.openNumber("FinanceTransaction", "amountMinor", row.amountMinorEnc, row.amountMinor));
    spend[row.categoryId] = (spend[row.categoryId] ?? 0) + amount;
  }
  return spend;
}

export function getExpenseByCategory(
  executor: LedgerExecutor,
  userId: string,
  month: MonthKey,
): Promise<Record<string, number>> {
  return getExpenseByCategoryBetween(executor, userId, month, month);
}

export async function getBudgetsForUser(
  executor: LedgerExecutor,
  userId: string,
  month: MonthKey,
): Promise<ResolvedBudgets> {
  const [budgets, categories, spendByCategory] = await Promise.all([
    getBudgetRows(executor, userId, month),
    getExpenseCategories(executor, userId),
    getExpenseByCategory(executor, userId, month),
  ]);
  return resolveBudgets({ month, budgets, categories, spendByCategory });
}

// Everything the Budgets page shows for `month`: the resolved budgets, the
// categories that could take one, and the 6 months before it as the basis for
// "Avg last 6 months".
export async function getBudgetsViewForUser(
  executor: LedgerExecutor,
  userId: string,
  month: MonthKey,
  today: string,
): Promise<BudgetsView> {
  const [budgets, categories, spendByCategory, history] = await Promise.all([
    getBudgetRows(executor, userId, month),
    getExpenseCategories(executor, userId),
    getExpenseByCategory(executor, userId, month),
    getExpenseByCategoryBetween(executor, userId, addMonths(month, -BUDGET_SUGGESTION_MONTHS), addMonths(month, -1)),
  ]);
  const resolved = resolveBudgets({ month, budgets, categories, spendByCategory });
  return buildBudgetsView({ month, today, resolved, categories, history });
}
