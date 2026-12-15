// The pure rules behind merging categories (spec 11 FT-SET-04), kept apart
// from the database so they can be tested on their own.

import type { CategoryKind } from "@/lib/finance/constants";

export type MergeSide = { id: string; kind: CategoryKind; parentId: string | null };

// Why `from` can't be merged into `into`, or null when it can. A category goes
// into another category; a subcategory goes into a category or another
// subcategory. Never into itself, across kinds, or into its own subcategory.
export function mergeRefusal(from: MergeSide, into: MergeSide): string | null {
  if (from.id === into.id) return "Choose a different category to merge into.";
  if (from.kind !== into.kind) return "Merge works within Expense or within Income, not across them.";
  if (into.parentId === from.id) return "A category can't be merged into its own subcategory.";
  if (from.parentId === null && into.parentId !== null) {
    return "Merge a category into another category, not into one of its subcategories.";
  }
  return null;
}

export type BudgetEntry = {
  // First of the month, or null for the category's default budget.
  month: string | null;
  amountMinor: number;
};

export type BudgetMergePlan = {
  // Budgets that move over unchanged (the target has none for that month).
  moves: BudgetEntry[];
  // Budgets that exist on both sides: the target ends up with the sum.
  sums: { month: string | null; fromMinor: number; intoMinor: number; totalMinor: number }[];
};

// Which of A's budgets move under B and which add into one B already has.
export function planBudgetMerge(from: readonly BudgetEntry[], into: readonly BudgetEntry[]): BudgetMergePlan {
  const intoByMonth = new Map(into.map((entry) => [entry.month ?? "", entry.amountMinor]));
  const plan: BudgetMergePlan = { moves: [], sums: [] };
  for (const entry of from) {
    const existing = intoByMonth.get(entry.month ?? "");
    if (existing === undefined) {
      plan.moves.push(entry);
    } else {
      plan.sums.push({
        month: entry.month,
        fromMinor: entry.amountMinor,
        intoMinor: existing,
        totalMinor: entry.amountMinor + existing,
      });
    }
  }
  return plan;
}

export type ChildSplit<T> = {
  // Subcategories that move under the target as they are.
  moved: T[];
  // Subcategories whose name the target already has: [from, twin].
  merged: [T, T][];
};

// A's subcategories against B's: same (normalized) names merge, the rest move.
export function splitChildren<T extends { nameNormalized: string }>(
  fromChildren: readonly T[],
  intoChildren: readonly T[],
): ChildSplit<T> {
  const twins = new Map(intoChildren.map((child) => [child.nameNormalized, child]));
  const split: ChildSplit<T> = { moved: [], merged: [] };
  for (const child of fromChildren) {
    const twin = twins.get(child.nameNormalized);
    if (twin) split.merged.push([child, twin]);
    else split.moved.push(child);
  }
  return split;
}
