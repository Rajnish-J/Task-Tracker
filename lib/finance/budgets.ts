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
import { formatMoney, sumMinor } from "@/lib/finance/money";
import { addMonths, currentMonth, monthBounds, type MonthKey } from "@/lib/finance/month";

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
  // The amount in force this month (the override if there is one).
  budgetMinor: number;
  source: "default" | "override";
  // Both rows, so the editor can say what clearing one would leave behind.
  defaultMinor: number | null;
  overrideMinor: number | null;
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
  const defaults = new Map<string, number>();
  const overrides = new Map<string, number>();
  for (const row of budgets) {
    if (row.month === null) {
      if (!defaults.has(row.categoryId)) defaults.set(row.categoryId, row.amountMinor);
    } else if (row.month === monthStart) {
      overrides.set(row.categoryId, row.amountMinor);
    }
  }
  const effective = new Map<string, { amountMinor: number; source: ResolvedBudget["source"] }>();
  for (const [categoryId, amountMinor] of defaults) effective.set(categoryId, { amountMinor, source: "default" });
  for (const [categoryId, amountMinor] of overrides) effective.set(categoryId, { amountMinor, source: "override" });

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
      defaultMinor: defaults.get(categoryId) ?? null,
      overrideMinor: overrides.get(categoryId) ?? null,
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

// ---------------------------------------------------------------------------
// The Budgets page (spec 8 FT-BUDGET-02)
// ---------------------------------------------------------------------------

// "Avg last 6 months" looks back this many months before the viewed one.
export const BUDGET_SUGGESTION_MONTHS = 6;

export type BudgetSummary = {
  budgetedMinor: number;
  spentMinor: number;
  // Negative when the budgeted categories together are over.
  remainingMinor: number;
  overCount: number;
};

// The strip above the table. Spent counts the budgeted categories only
// (spend with no budget is listed under it), so it is comparable with the
// budgeted total.
export function summariseBudgets(budgets: readonly ResolvedBudget[]): BudgetSummary {
  const budgetedMinor = sumMinor(budgets.map((budget) => budget.budgetMinor));
  const spentMinor = sumMinor(budgets.map((budget) => budget.spentMinor));
  return {
    budgetedMinor,
    spentMinor,
    remainingMinor: budgetedMinor - spentMinor,
    overCount: budgets.filter((budget) => budgetLevel(budget.pct) === "over").length,
  };
}

function daysInMonth(month: MonthKey): number {
  return Number(monthBounds(month).to.slice(8, 10));
}

// "12 days left · ₹800/day to stay on budget" for the current month; null for
// past months (they show final values). Today still counts as a day to spend.
export function daysLeftHint(month: MonthKey, today: string, remainingMinor: number): string | null {
  if (month !== currentMonth(today)) return null;
  const left = daysInMonth(month) - Number(today.slice(8, 10)) + 1;
  const days = `${left} ${left === 1 ? "day" : "days"} left`;
  if (remainingMinor <= 0) return `${days} · over budget`;
  return `${days} · ${formatMoney(Math.floor(remainingMinor / left))}/day to stay on budget`;
}

// The average monthly spend, in whole rupees; null when nothing was spent.
export function suggestBudget(totalMinor: number, months: number = BUDGET_SUGGESTION_MONTHS): number | null {
  if (totalMinor <= 0 || months <= 0) return null;
  const rupees = Math.round(totalMinor / months / 100);
  return rupees > 0 ? rupees * 100 : null;
}

export type BudgetCandidate = {
  categoryId: string;
  name: string;
  icon: string | null;
  // The average of the previous 6 months, null without history.
  suggestionMinor: number | null;
};
export type UnbudgetedCandidate = BudgetCandidate & { spentMinor: number };

export type BudgetsView = {
  month: MonthKey;
  isCurrentMonth: boolean;
  rows: ResolvedBudget[];
  // Spend this month with no budget, largest first.
  unbudgeted: UnbudgetedCandidate[];
  // Active categories with neither a budget nor spend this month.
  others: BudgetCandidate[];
};

export function buildBudgetsView({
  month,
  today,
  resolved,
  categories,
  history,
}: {
  month: MonthKey;
  today: string;
  resolved: ResolvedBudgets;
  categories: readonly BudgetCategory[];
  // Σ expense per top-level category over the BUDGET_SUGGESTION_MONTHS before `month`.
  history: Readonly<Record<string, number>>;
}): BudgetsView {
  const settable = categories.filter((category) => category.parentId === null && !category.archived);
  const settableIds = new Set(settable.map((category) => category.id));
  const suggestionFor = (categoryId: string) => suggestBudget(history[categoryId] ?? 0);

  const unbudgeted = resolved.unbudgeted
    // An archived category's spend stays in history but can't take a budget.
    .filter((spend) => settableIds.has(spend.categoryId))
    .map((spend) => ({ ...spend, suggestionMinor: suggestionFor(spend.categoryId) }));

  const taken = new Set([
    ...resolved.budgets.map((budget) => budget.categoryId),
    ...resolved.unbudgeted.map((spend) => spend.categoryId),
  ]);
  const others = settable
    .filter((category) => !taken.has(category.id))
    .map((category) => ({
      categoryId: category.id,
      name: category.name,
      icon: category.icon,
      suggestionMinor: suggestionFor(category.id),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return {
    month,
    isCurrentMonth: month === currentMonth(today),
    rows: resolved.budgets,
    unbudgeted,
    others,
  };
}

export type BudgetEdit = { categoryId: string; scope: "default" | "month"; amountMinor: number };

// The row as it will look once `edit` is saved, for the optimistic update. A
// default edit under an override changes nothing this month (the override wins).
export function applyBudgetEdit(row: ResolvedBudget, edit: BudgetEdit): ResolvedBudget {
  if (row.categoryId !== edit.categoryId) return row;
  const defaultMinor = edit.scope === "default" ? edit.amountMinor : row.defaultMinor;
  const overrideMinor = edit.scope === "month" ? edit.amountMinor : row.overrideMinor;
  const source = overrideMinor !== null ? "override" : "default";
  const budgetMinor = overrideMinor ?? defaultMinor ?? row.budgetMinor;
  return {
    ...row,
    defaultMinor,
    overrideMinor,
    source,
    budgetMinor,
    remainingMinor: budgetMinor - row.spentMinor,
    pct: (row.spentMinor / budgetMinor) * 100,
  };
}

// ---------------------------------------------------------------------------
// Overspend warnings (spec 8 FT-BUDGET-03)
// ---------------------------------------------------------------------------

const LEVEL_RANK: Record<BudgetLevel, number> = { neutral: 0, warning: 1, over: 2 };

// The level a change from `beforePct` to `afterPct` newly reaches, or null when
// it stays where it was (or goes down). A save warns only on the crossing into
// 80% or into over 100%, so each category warns once per level, not on every
// expense after it.
export function crossedBudgetLevel(beforePct: number, afterPct: number): Exclude<BudgetLevel, "neutral"> | null {
  const before = budgetLevel(beforePct);
  const after = budgetLevel(afterPct);
  if (LEVEL_RANK[after] <= LEVEL_RANK[before]) return null;
  return after === "neutral" ? null : after;
}

export type BudgetWarning = { categoryName: string; level: "warning" | "over"; pct: number };

export function budgetWarningText(warning: BudgetWarning): string {
  const pct = Math.round(warning.pct);
  return warning.level === "over"
    ? `Over budget: ${warning.categoryName} is at ${pct}% of its monthly budget.`
    : `${warning.categoryName} has used ${pct}% of its monthly budget.`;
}

// The warning for adding `addedMinor` to a category that has spent
// `spentMinor` of `budgetMinor`, or null when it doesn't cross a threshold.
export function budgetWarningFor(
  categoryName: string,
  budgetMinor: number,
  spentMinor: number,
  addedMinor: number,
): BudgetWarning | null {
  if (budgetMinor <= 0) return null;
  const before = (spentMinor / budgetMinor) * 100;
  const after = ((spentMinor + addedMinor) / budgetMinor) * 100;
  const level = crossedBudgetLevel(before, after);
  return level ? { categoryName, level, pct: after } : null;
}

// "Food: ₹6,200 of ₹8,000 used · this makes it 84%". Without an amount yet
// it just states where the category stands.
export function budgetHintText(
  categoryName: string,
  budgetMinor: number,
  spentMinor: number,
  addedMinor: number | null,
): { text: string; level: BudgetLevel } {
  const base = `${categoryName}: ${formatMoney(spentMinor)} of ${formatMoney(budgetMinor)} used`;
  if (addedMinor === null || addedMinor <= 0) return { text: base, level: budgetLevel((spentMinor / budgetMinor) * 100) };
  const after = ((spentMinor + addedMinor) / budgetMinor) * 100;
  return { text: `${base} · this makes it ${Math.round(after)}%`, level: budgetLevel(after) };
}

export function hasOverBudget(budgets: readonly ResolvedBudget[]): boolean {
  return budgets.some((budget) => budgetLevel(budget.pct) === "over");
}

// ---------------------------------------------------------------------------
// Copy last month (spec 8 FT-BUDGET-04)
// ---------------------------------------------------------------------------

export type CopyItem = { categoryId: string; name: string; icon: string | null; amountMinor: number };
export type CopyOverwrite = CopyItem & { fromMinor: number };

export type CopyPlan = {
  // Categories with no override this month: one is created.
  toCreate: CopyItem[];
  // Categories that already have an override with a different amount.
  toOverwrite: CopyOverwrite[];
  // Categories whose amount this month already equals last month's.
  unchanged: number;
};

// What "Copy from last month" would do: a month override equal to last
// month's effective budget for each category. Where this month already pays
// that amount, by an override or by the default, nothing is written.
export function planCopy(
  previous: readonly ResolvedBudget[],
  current: readonly ResolvedBudget[],
  currentOverrides: ReadonlyMap<string, number>,
): CopyPlan {
  const standing = new Map(current.map((budget) => [budget.categoryId, budget.budgetMinor]));
  const plan: CopyPlan = { toCreate: [], toOverwrite: [], unchanged: 0 };
  for (const budget of previous) {
    const item = { categoryId: budget.categoryId, name: budget.name, icon: budget.icon, amountMinor: budget.budgetMinor };
    const override = currentOverrides.get(budget.categoryId);
    if (override !== undefined) {
      if (override === budget.budgetMinor) plan.unchanged += 1;
      else plan.toOverwrite.push({ ...item, fromMinor: override });
    } else if (standing.get(budget.categoryId) === budget.budgetMinor) {
      plan.unchanged += 1;
    } else {
      plan.toCreate.push(item);
    }
  }
  return plan;
}

export function previousMonthOf(month: MonthKey): MonthKey {
  return addMonths(month, -1);
}
