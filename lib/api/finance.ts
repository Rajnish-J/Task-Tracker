import { z } from "zod";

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

