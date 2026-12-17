import { z } from "zod";

import { currentMonth, isMonthKey, type MonthKey } from "@/lib/finance/month";

// A JSON object body; the finance schemas parse it themselves (some take
// today, which depends on the request's zone). A ZodError becomes a 400 with
// field errors.
export const financeBody = z.record(z.string(), z.unknown());

// `?month=YYYY-MM`, defaulting to the month of the request's today.
export const monthQuery = z.object({
  month: z
    .string()
    .refine((value) => isMonthKey(value), "That month isn't valid.")
    .optional(),
});

export function monthFor(query: { month?: string }, today: string): MonthKey {
  return (query.month as MonthKey | undefined) ?? currentMonth(today);
}
