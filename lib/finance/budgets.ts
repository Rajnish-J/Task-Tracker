// Budget resolution (spec 8 FT-BUDGET-01, read side). Pure: the SQL layer
// (lib/finance/budget-queries.ts) hands it the budget rows, the expense
// categories and the month's spend per category, and it resolves the
// effective budget per top-level expense category.
//
//   A budget row with month NULL is the default for every month; a row for
//   the month itself is that month's override and wins over the default.
//   Spend is the Σ of `expense` rows in the category, subcategories included.

import {
  BUDGET_OVER_PCT,
  BUDGET_WARNING_PCT,
  type BudgetLevel,
} from "@/lib/finance/constants";
import { sumMinor } from "@/lib/finance/money";
import type { MonthKey } from "@/lib/finance/month";

export type BudgetRow = {
  categoryId: string;
  // "YYYY-MM-01" for an override, null for the default.
  month: string | null;
  amountMinor: number;
};

export type BudgetCategory = {
  id: string;
  parentId: string | null;
  name: string;
  icon: string | null;
  color: string | null;
  archived: boolean;
};

export type ResolvedBudget = {
  categoryId: string;
  name: string;
  icon: string | null;
  color: string | null;
  budgetMinor: number;
  source: "default" | "override";
  spentMinor: number;
  // May be negative (over budget).
  remainingMinor: number;
  // Spent as a % of the budget, unclamped.
  pct: number;
};

export type UnbudgetedSpend = {
  categoryId: string;
  name: string;
  icon: string | null;
  spentMinor: number;
};

export type ResolvedBudgets = { budgets: ResolvedBudget[]; unbudgeted: UnbudgetedSpend[] };

export function budgetLevel(pct: number): BudgetLevel {
  if (pct > BUDGET_OVER_PCT) return "over";
  if (pct >= BUDGET_WARNING_PCT) return "warning";
  return "neutral";
}

export function resolveBudgets({
  month,
  budgets,
  categories,
  spendByCategory,
}: {
  month: MonthKey;
  budgets: readonly BudgetRow[];
  // The user's expense categories (both levels).
  categories: readonly BudgetCategory[];
  // Spend per category id; a subcategory's spend rolls up to its parent.
  spendByCategory: Readonly<Record<string, number>>;
}): ResolvedBudgets {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const topOf = (id: string) => {
    const category = byId.get(id);
    return category?.parentId ?? id;
  };

  const spent = new Map<string, number>();
  for (const [categoryId, amount] of Object.entries(spendByCategory)) {
    const top = topOf(categoryId);
    spent.set(top, sumMinor([spent.get(top) ?? 0, amount]));
  }

  const monthStart = `${month}-01`;
  const effective = new Map<string, { amountMinor: number; source: ResolvedBudget["source"] }>();
  for (const row of budgets) {
    if (row.month === null) {
      if (!effective.has(row.categoryId)) effective.set(row.categoryId, { amountMinor: row.amountMinor, source: "default" });
    } else if (row.month === monthStart) {
      effective.set(row.categoryId, { amountMinor: row.amountMinor, source: "override" });
    }
  }

  const resolved: ResolvedBudget[] = [];
  for (const [categoryId, budget] of effective) {
    const category = byId.get(categoryId);
    // Only top-level categories carry budgets; archived ones are kept but hidden.
    if (!category || category.parentId !== null || category.archived) continue;
    const spentMinor = spent.get(categoryId) ?? 0;
    resolved.push({
      categoryId,
      name: category.name,
      icon: category.icon,
      color: category.color,
      budgetMinor: budget.amountMinor,
      source: budget.source,
      spentMinor,
      remainingMinor: budget.amountMinor - spentMinor,
      pct: (spentMinor / budget.amountMinor) * 100,
    });
  }
  resolved.sort((a, b) => a.name.localeCompare(b.name));

  const unbudgeted: UnbudgetedSpend[] = [];
  for (const [categoryId, spentMinor] of spent) {
    if (spentMinor === 0 || resolved.some((budget) => budget.categoryId === categoryId)) continue;
    const category = byId.get(categoryId);
    unbudgeted.push({ categoryId, name: category?.name ?? "Uncategorised", icon: category?.icon ?? null, spentMinor });
  }
  unbudgeted.sort((a, b) => b.spentMinor - a.spentMinor);

  return { budgets: resolved, unbudgeted };
}

// The Overview's widget: the `limit` budgets with the highest % used.
export function topBudgetsByUse(budgets: readonly ResolvedBudget[], limit = 5): ResolvedBudget[] {
  return [...budgets].sort((a, b) => b.pct - a.pct || b.spentMinor - a.spentMinor).slice(0, limit);
}
