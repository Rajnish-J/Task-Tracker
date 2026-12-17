import { clearBudgetSchema, setBudgetSchema } from "@/lib/finance/schemas";
import { budgetLevel } from "@/lib/finance/budgets";
import type { MonthKey } from "@/lib/finance/month";
import { formatMoney } from "@/lib/finance/money";

import { fieldErrors } from "~/lib/ui/forms";

export type BudgetScope = "default" | "month";
export { budgetLevel };

// The body POST /finance/budgets/set takes; a month-scope budget is an override for that month only.
export const setBody = (categoryId: string, amount: string, scope: BudgetScope, month: MonthKey) =>
  ({ categoryId, amount, scope, ...(scope === "month" ? { month } : {}) });
export const clearBody = (categoryId: string, scope: BudgetScope, month: MonthKey) =>
  ({ categoryId, scope, ...(scope === "month" ? { month } : {}) });

export const validateBudget = (categoryId: string, amount: string, scope: BudgetScope, month: MonthKey) =>
  fieldErrors(setBudgetSchema, setBody(categoryId, amount, scope, month)).errors;
export const validateClear = (categoryId: string, scope: BudgetScope, month: MonthKey) =>
  fieldErrors(clearBudgetSchema, clearBody(categoryId, scope, month)).errors;

// The words the budget row shows under its meter.
export function budgetCaption(spentMinor: number, budgetMinor: number, remainingMinor: number): { left: string; right: string } {
  return {
    left: `${formatMoney(spentMinor)} of ${formatMoney(budgetMinor)}`,
    right: remainingMinor < 0 ? `${formatMoney(-remainingMinor)} over` : `${formatMoney(remainingMinor)} left`,
  };
}
