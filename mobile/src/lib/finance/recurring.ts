import { occurrenceSchema, postOccurrenceSchema, recurringRuleSchema } from "@/lib/finance/schemas";
import { RECURRING_MODE_VALUES, type RecurringKind, type RecurringMode } from "@/lib/finance/constants";
import { addMonths, currentMonth, type MonthKey } from "@/lib/finance/month";
import { scheduleLabel } from "@/lib/finance/recurring";
import { minorToInput } from "@/lib/finance/transaction-form";

import { fieldErrors } from "~/lib/ui/forms";

import type { RuleRow } from "./types";

export { scheduleLabel, RECURRING_MODE_VALUES };

export type RuleForm = {
  kind: RecurringKind; amount: string; accountId: string; toAccountId: string; categoryId: string; subcategoryId: string;
  description: string; dayOfMonth: string; startMonth: string; endMonth: string; mode: RecurringMode;
};

export const emptyRule = (today: string, accountId: string): RuleForm => ({
  kind: "expense", amount: "", accountId, toAccountId: "", categoryId: "", subcategoryId: "", description: "",
  dayOfMonth: String(Number(today.slice(8, 10))), startMonth: currentMonth(today), endMonth: "", mode: "confirm",
});

export const ruleFormFrom = (r: RuleRow): RuleForm => ({
  kind: r.kind as RecurringKind, amount: minorToInput(r.amountMinor), accountId: r.accountId, toAccountId: r.toAccountId ?? "",
  categoryId: r.categoryId ?? "", subcategoryId: r.subcategoryId ?? "", description: r.description ?? "", dayOfMonth: String(r.dayOfMonth),
  startMonth: r.startMonth.slice(0, 7), endMonth: r.endMonth ? r.endMonth.slice(0, 7) : "", mode: r.mode as RecurringMode,
});

// The body POST/PATCH /finance/recurring take: only the fields the kind uses.
export function ruleBody(f: RuleForm) {
  const base = { kind: f.kind, amount: f.amount, accountId: f.accountId, description: f.description, dayOfMonth: f.dayOfMonth, startMonth: f.startMonth, endMonth: f.endMonth, mode: f.mode };
  if (f.kind === "transfer") return { ...base, toAccountId: f.toAccountId };
  return { ...base, categoryId: f.categoryId, ...(f.subcategoryId ? { subcategoryId: f.subcategoryId } : {}) };
}

export const validateRule = (f: RuleForm, today: string) => fieldErrors(recurringRuleSchema(today), ruleBody(f)).errors;

// Start months for the picker: a year back to the 24 months the schema allows ahead.
export const monthOptions = (today: string): { value: MonthKey; label: string }[] =>
  Array.from({ length: 37 }, (_, i) => addMonths(currentMonth(today), i - 12)).map((m) => ({ value: m, label: m }));

export const validateOccurrence = (ruleId: string, month: string, amountMinor?: number) =>
  amountMinor === undefined ? fieldErrors(occurrenceSchema, { ruleId, month }).errors : fieldErrors(postOccurrenceSchema, { ruleId, month, amountMinor }).errors;

export const dueTotal = (items: { rule: { amountMinor: number } }[]) => items.reduce((s, i) => s + i.rule.amountMinor, 0);
