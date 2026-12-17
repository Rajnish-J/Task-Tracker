// Reads for the category manager (spec 11 FT-SET-03): the tree with how much
// each category is used, and the per-category reference counts that decide
// whether it can be deleted.

import { and, asc, eq, inArray, or, sql } from "drizzle-orm";

import {
  financeBudgets,
  financeCategories,
  financeCategoryMappings,
  financeRecurringRules,
  financeTransactions,
} from "@/lib/db/finance-schema";
import type { CategoryKind } from "@/lib/finance/constants";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { userCipher } from "@/lib/security/cipher";

export type CategoryUsage = {
  // Every transaction that uses it (a category includes its subcategories').
  transactions: number;
  // Income or expense booked to it since the start of `yearStart`'s year.
  yearMinor: number;
  budgets: number;
  rules: number;
  mappings: number;
};

export const EMPTY_USAGE: CategoryUsage = { transactions: 0, yearMinor: 0, budgets: 0, rules: 0, mappings: 0 };

export type CategoryNode = {
  id: string;
  kind: CategoryKind;
  parentId: string | null;
  name: string;
  icon: string | null;
  color: string | null;
  sortOrder: number;
  archived: boolean;
  usage: CategoryUsage;
};

// Reference counts for the given categories, keyed by id. A category's own
// number counts rows that point at it; callers add up a parent's children.
export async function getCategoryUsage(
  executor: LedgerExecutor,
  userId: string,
  ids: readonly string[],
  yearStart: string,
): Promise<Map<string, CategoryUsage>> {
  const usage = new Map<string, CategoryUsage>(ids.map((id) => [id, { ...EMPTY_USAGE }]));
  if (ids.length === 0) return usage;
  const idList = [...ids];

  const t = financeTransactions;
  const [txnRows, cipher, budgets, rulesByCategory, rulesBySub, mapByCategory, mapBySub] = await Promise.all([
    // Amounts are encrypted: counted and summed here, not in SQL (AND-SEC-03).
    executor
      .select({
        categoryId: t.categoryId,
        subcategoryId: t.subcategoryId,
        occurredOn: t.occurredOn,
        amountMinor: t.amountMinor,
        amountMinorEnc: t.amountMinorEnc,
      })
      .from(t)
      .where(and(eq(t.userId, userId), or(inArray(t.categoryId, idList), inArray(t.subcategoryId, idList)))),
    userCipher(userId),
    executor
      .select({ id: financeBudgets.categoryId, n: sql<number>`count(*)` })
      .from(financeBudgets)
      .where(and(eq(financeBudgets.userId, userId), inArray(financeBudgets.categoryId, idList)))
      .groupBy(financeBudgets.categoryId),
    executor
      .select({ id: financeRecurringRules.categoryId, n: sql<number>`count(*)` })
      .from(financeRecurringRules)
      .where(and(eq(financeRecurringRules.userId, userId), inArray(financeRecurringRules.categoryId, idList)))
      .groupBy(financeRecurringRules.categoryId),
    executor
      .select({ id: financeRecurringRules.subcategoryId, n: sql<number>`count(*)` })
      .from(financeRecurringRules)
      .where(and(eq(financeRecurringRules.userId, userId), inArray(financeRecurringRules.subcategoryId, idList)))
      .groupBy(financeRecurringRules.subcategoryId),
    executor
      .select({ id: financeCategoryMappings.categoryId, n: sql<number>`count(*)` })
      .from(financeCategoryMappings)
      .where(and(eq(financeCategoryMappings.userId, userId), inArray(financeCategoryMappings.categoryId, idList)))
      .groupBy(financeCategoryMappings.categoryId),
    executor
      .select({ id: financeCategoryMappings.subcategoryId, n: sql<number>`count(*)` })
      .from(financeCategoryMappings)
      .where(and(eq(financeCategoryMappings.userId, userId), inArray(financeCategoryMappings.subcategoryId, idList)))
      .groupBy(financeCategoryMappings.subcategoryId),
  ]);

  const bump = (id: string | null, patch: (value: CategoryUsage) => void) => {
    const value = id === null ? undefined : usage.get(id);
    if (value) patch(value);
  };
  for (const row of txnRows) {
    const amount = Number(cipher.openNumber("FinanceTransaction", "amountMinor", row.amountMinorEnc, row.amountMinor));
    const inYear = row.occurredOn >= yearStart;
    for (const id of [row.categoryId, row.subcategoryId]) {
      bump(id, (value) => {
        value.transactions += 1;
        if (inYear) value.yearMinor += amount;
      });
    }
  }
  for (const row of budgets) bump(row.id, (value) => (value.budgets += Number(row.n)));
  for (const row of [...rulesByCategory, ...rulesBySub]) bump(row.id, (value) => (value.rules += Number(row.n)));
  for (const row of [...mapByCategory, ...mapBySub]) bump(row.id, (value) => (value.mappings += Number(row.n)));
  return usage;
}

export function addUsage(a: CategoryUsage, b: CategoryUsage): CategoryUsage {
  return {
    transactions: a.transactions + b.transactions,
    yearMinor: a.yearMinor + b.yearMinor,
    budgets: a.budgets + b.budgets,
    rules: a.rules + b.rules,
    mappings: a.mappings + b.mappings,
  };
}

// Every category and subcategory of the user in display order, each with its
// own usage. A subcategory's rows also carry the parent's category id, so a
// parent's transaction count already includes them.
export async function getCategoryNodes(
  executor: LedgerExecutor,
  userId: string,
  yearStart: string,
): Promise<CategoryNode[]> {
  const rows = await executor
    .select()
    .from(financeCategories)
    .where(eq(financeCategories.userId, userId))
    .orderBy(asc(financeCategories.sortOrder), asc(financeCategories.name));
  const usage = await getCategoryUsage(
    executor,
    userId,
    rows.map((row) => row.id),
    yearStart,
  );
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind as CategoryKind,
    parentId: row.parentId,
    name: row.name,
    icon: row.icon,
    color: row.color,
    sortOrder: row.sortOrder,
    archived: row.archivedAt !== null,
    usage: usage.get(row.id) ?? { ...EMPTY_USAGE },
  }));
}
