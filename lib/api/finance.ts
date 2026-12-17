import { z } from "zod";

import { db } from "@/lib/db";
import { getBudgetsForUser } from "@/lib/finance/budget-queries";
import { parseFinanceMonth, type MonthKey } from "@/lib/finance/month";

// A JSON object body; the finance schemas parse it themselves (some take
// today, which depends on the request's zone). A ZodError becomes a 400 with
// field errors.
export const financeBody = z.record(z.string(), z.unknown());

// `?month=YYYY-MM`. Like the web, a missing, malformed or future month means
// the current month.
export const monthQuery = z.object({ month: z.string().optional() });

export function monthFor(query: { month?: string }, today: string): MonthKey {
  return parseFinanceMonth(query.month, today).month;
}

// `?account=<id>`: an account to scope a statement or chain to. An unknown or
// archived id falls back to all accounts, as on the web (`fellBack` says so).
export const accountQuery = z.object({ account: z.string().optional() });

// The category's budget and spend this month, read before an expense is saved
// so the warning is about that save. Null when it has no budget; a failed read
// never blocks the save.
export async function budgetStanding(userId: string, month: MonthKey, categoryId: string) {
  try {
    const { budgets } = await getBudgetsForUser(db, userId, month);
    const found = budgets.find((budget) => budget.categoryId === categoryId);
    return found ? { name: found.name, budgetMinor: found.budgetMinor, spentMinor: found.spentMinor } : null;
  } catch (error) {
    console.error("[finance] budget standing failed", error);
    return null;
  }
}
