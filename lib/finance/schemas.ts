// Zod schemas for finance writes. Value sets come from lib/finance/constants
// (FT-DB-01); spec 5 / 13 add the transaction schemas here.

import { z } from "zod";

import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { isIsoDate } from "@/lib/health/dates";

// A row id: cuid2 (lowercase letters and digits). The shape check keeps
// arbitrary strings out of queries; the user-scoped lookup is the real check.
export const financeIdSchema = z
  .string({ error: "That account no longer exists." })
  .trim()
  .min(1, "That account no longer exists.")
  .max(64, "That account no longer exists.")
  .regex(/^[a-z0-9]+$/, "That account no longer exists.");

// A real calendar day, not after the user's today.
export function pastOrTodaySchema(today: string) {
  return z
    .string({ error: "Choose a date." })
    .trim()
    .refine(isIsoDate, "Choose a valid date.")
    .refine((value) => value <= today, "The date can't be in the future.");
}

export function reconcilePreviewSchema(today: string) {
  return z.object({
    accountId: financeIdSchema,
    onDate: pastOrTodaySchema(today),
  });
}

export function reconcileSchema(today: string) {
  return reconcilePreviewSchema(today).extend({
    // Integer paise; a balance may be negative (an overdrawn card).
    actualBalanceMinor: z
      .number({ error: "Enter the balance as an amount." })
      .int("Enter the balance in rupees and paise.")
      .refine((value) => Math.abs(value) <= FINANCE_LIMITS.maxAmountMinor, "That balance is above ₹1 crore."),
    note: z
      .string()
      .trim()
      .max(FINANCE_LIMITS.maxDescription, `Keep the note under ${FINANCE_LIMITS.maxDescription} characters.`)
      .optional()
      .transform((value) => (value ? value : undefined)),
  });
}

// What reconcileAccountCore takes. The schema's output satisfies it; the note
// is optional so callers other than the action (scripts, tests) can omit it.
export type ReconcileValues = {
  accountId: string;
  onDate: string;
  actualBalanceMinor: number;
  note?: string;
};
export type ReconcilePreviewValues = z.infer<ReturnType<typeof reconcilePreviewSchema>>;

export function toFinanceFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}
