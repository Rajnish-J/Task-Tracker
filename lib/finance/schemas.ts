// Zod schemas for finance writes. Value sets come from lib/finance/constants
// (FT-DB-01); spec 5 / 13 add the transaction schemas here.

import { z } from "zod";

import {
  ACCOUNT_TYPE_VALUES,
  CATEGORY_KIND_VALUES,
  FINANCE_LIMITS,
  RECURRING_MODE_VALUES,
  type RecurringMode,
} from "@/lib/finance/constants";
import { addMonths, compareMonths, currentMonth, isMonthKey, type MonthKey } from "@/lib/finance/month";
import { parseMoneyInput } from "@/lib/finance/money";
import { normalizeFinanceName } from "@/lib/finance/text";
import { addYearsIso, isIsoDate, isTimeOfDay } from "@/lib/health/dates";
import { FUTURE_TIME_MESSAGE } from "@/lib/health/log-time";

// A row id: cuid2 (lowercase letters and digits). The shape check keeps
// arbitrary strings out of queries; the user-scoped lookup is the real check.
export const idSchema = z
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
    accountId: idSchema,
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

// Recurring due items (spec 9 FT-RECUR-02): post or skip one (rule, month).
const ruleIdSchema = z
  .string({ error: "That recurring item no longer exists." })
  .trim()
  .min(1, "That recurring item no longer exists.")
  .max(64, "That recurring item no longer exists.")
  .regex(/^[a-z0-9]+$/, "That recurring item no longer exists.");

export const occurrenceSchema = z.object({
  ruleId: ruleIdSchema,
  month: z
    .string({ error: "Choose a month." })
    .refine(isMonthKey, "Choose a valid month.")
    .transform((value) => value as MonthKey),
});

export const postOccurrenceSchema = occurrenceSchema.extend({
  // Overrides the rule's amount for this month only.
  amountMinor: z
    .number({ error: "Enter the amount." })
    .int("Enter the amount in rupees and paise.")
    .min(FINANCE_LIMITS.minAmountMinor, "Enter an amount above ₹0.")
    .max(FINANCE_LIMITS.maxAmountMinor, "That amount is above ₹1 crore.")
    .optional(),
});

export type OccurrenceValues = z.infer<typeof occurrenceSchema>;
export type PostOccurrenceValues = z.infer<typeof postOccurrenceSchema>;

// ---------------------------------------------------------------------------
// Recurring rules (spec 9 FT-RECUR-01)
// ---------------------------------------------------------------------------

// A rule's start month may be at most this far ahead of the current one.
const RULE_MAX_MONTHS_AHEAD = 24;

const ruleMonthSchema = z
  .string({ error: "Choose a month." })
  .refine(isMonthKey, "Choose a valid month.")
  .transform((value) => value as MonthKey);

// "" and null mean "no end month".
const ruleEndMonthSchema = z
  .union([ruleMonthSchema, z.literal(""), z.null()])
  .optional()
  .transform((value) => (value ? value : null));

const ruleDaySchema = z.coerce
  .number({ error: "Enter a day from 1 to 31." })
  .int("Enter a day from 1 to 31.")
  .min(1, "Enter a day from 1 to 31.")
  .max(31, "Enter a day from 1 to 31.");

const ruleModeSchema = z.enum(RECURRING_MODE_VALUES, { error: "Choose how this item is posted." });

// The fields every kind shares. `today` bounds how far ahead a rule may start.
function ruleCommon(today: string) {
  const latest = addMonths(currentMonth(today), RULE_MAX_MONTHS_AHEAD);
  return {
    amount: amountSchema,
    accountId: accountRef,
    description: descriptionSchema,
    dayOfMonth: ruleDaySchema,
    startMonth: ruleMonthSchema.refine(
      (value) => compareMonths(value, latest) <= 0,
      `A rule can start at most ${RULE_MAX_MONTHS_AHEAD} months ahead.`,
    ),
    endMonth: ruleEndMonthSchema,
    mode: ruleModeSchema,
  };
}

const END_BEFORE_START = "The end month can't be before the start month.";

const endsAfterStart = (value: { startMonth: MonthKey; endMonth: MonthKey | null }) =>
  value.endMonth === null || compareMonths(value.endMonth, value.startMonth) >= 0;

function ruleShapes(today: string) {
  const common = ruleCommon(today);
  const categorisedShape = { ...common, categoryId: categoryRef, subcategoryId: optionalRef(subcategoryRef) };
  return {
    expense: z.object({ ...categorisedShape, kind: z.literal("expense") }),
    income: z.object({ ...categorisedShape, kind: z.literal("income") }),
    transfer: z.object({ ...common, kind: z.literal("transfer"), toAccountId: toAccountRef }),
  };
}

const differentAccounts = (value: { accountId: string; toAccountId: string }) => value.accountId !== value.toAccountId;
const DIFFERENT_ACCOUNTS = "Choose two different accounts.";

export function recurringRuleSchema(today: string) {
  const shapes = ruleShapes(today);
  return z.discriminatedUnion("kind", [
    shapes.expense.refine(endsAfterStart, { message: END_BEFORE_START, path: ["endMonth"] }),
    shapes.income.refine(endsAfterStart, { message: END_BEFORE_START, path: ["endMonth"] }),
    shapes.transfer
      .refine(differentAccounts, { message: DIFFERENT_ACCOUNTS, path: ["toAccountId"] })
      .refine(endsAfterStart, { message: END_BEFORE_START, path: ["endMonth"] }),
  ]);
}

export function updateRecurringRuleSchema(today: string) {
  const shapes = ruleShapes(today);
  const id = { id: ruleIdSchema };
  return z.discriminatedUnion("kind", [
    shapes.expense.extend(id).refine(endsAfterStart, { message: END_BEFORE_START, path: ["endMonth"] }),
    shapes.income.extend(id).refine(endsAfterStart, { message: END_BEFORE_START, path: ["endMonth"] }),
    shapes.transfer
      .extend(id)
      .refine(differentAccounts, { message: DIFFERENT_ACCOUNTS, path: ["toAccountId"] })
      .refine(endsAfterStart, { message: END_BEFORE_START, path: ["endMonth"] }),
  ]);
}

// Pause, resume and delete take just the rule.
export const ruleTargetSchema = z.object({ id: ruleIdSchema });

type RuleBase = {
  amountMinor: number;
  accountId: string;
  description?: string;
  dayOfMonth: number;
  // "YYYY-MM"; the cores store it as the first of the month.
  startMonth: MonthKey;
  endMonth: MonthKey | null;
  mode: RecurringMode;
};
// A parsed rule, ready for the mutation cores (`amountMinor` is paise).
export type RuleInput = RuleBase &
  (
    | { kind: "expense" | "income"; categoryId: string; subcategoryId?: string }
    | { kind: "transfer"; toAccountId: string }
  );
export type UpdateRuleInput = RuleInput & { id: string };
export type RuleTargetValues = z.infer<typeof ruleTargetSchema>;

// The schemas' output (`amount` in paise) → the cores' input.
export function toRuleInput<T extends { amount: number }>(parsed: T): WithMinor<T> {
  return toTransactionInput(parsed);
}

// ---------------------------------------------------------------------------
// Transactions (spec 5 FT-TXN-01)
// ---------------------------------------------------------------------------

function refSchema(message: string) {
  return z
    .string({ error: message })
    .trim()
    .min(1, message)
    .max(64, message)
    .regex(/^[a-z0-9]+$/, message);
}

const transactionIdSchema = refSchema("This transaction no longer exists.");
const accountRef = refSchema("Choose an account.");
const toAccountRef = refSchema("Choose the account the money goes to.");
const categoryRef = refSchema("Choose a category.");
const subcategoryRef = refSchema("Choose a valid subcategory.");

// What the person typed ("1,00,000", "₹250.5") or a plain number → integer
// paise, 1 … ₹1 crore. A number is read as rupees, so 250.5 is ₹250.50 and
// 1.234 (three decimals) is rejected like the string "1.234".
export const moneySchema = z
  .union([z.string(), z.number()], { error: "Enter the amount." })
  .transform((value, ctx) => {
    const text = typeof value === "number" ? (Number.isFinite(value) ? String(value) : "") : value;
    const minor = parseMoneyInput(text);
    if (minor === null) {
      ctx.addIssue({ code: "custom", message: "Enter the amount in rupees and paise, like 250 or 99.50." });
      return z.NEVER;
    }
    if (minor < FINANCE_LIMITS.minAmountMinor) {
      ctx.addIssue({ code: "custom", message: "Enter an amount above ₹0." });
      return z.NEVER;
    }
    if (minor > FINANCE_LIMITS.maxAmountMinor) {
      ctx.addIssue({ code: "custom", message: "That amount is above ₹1 crore." });
      return z.NEVER;
    }
    return minor;
  });
const amountSchema = moneySchema;

// A calendar day, YYYY-MM-DD. Whether it may be in the future is a separate
// rule (pastOrTodaySchema / occurredOnSchema), because it needs "today".
export const isoDateSchema = z
  .string({ error: "Choose a date." })
  .trim()
  .refine(isIsoDate, "Choose a valid date.");

// A month as a month picker gives it ("2026-03"), or the first of the month as
// the database stores it ("2026-03-01"); both become the month key "2026-03".
// Any other day is rejected.
export const monthSchema = z
  .string({ error: "Choose a month." })
  .trim()
  .transform((value) => (/^\d{4}-\d{2}-01$/.test(value) ? value.slice(0, 7) : value))
  .refine(isMonthKey, "Choose a valid month.")
  .transform((value) => value as MonthKey);

// Not in the future, and at most ten years back.
function occurredOnSchema(today: string) {
  const earliest = addYearsIso(today, -FINANCE_LIMITS.maxYearsBack);
  return pastOrTodaySchema(today).refine(
    (value) => value >= earliest,
    `The date can't be more than ${FINANCE_LIMITS.maxYearsBack} years back.`,
  );
}

// The optional "HH:mm" a transaction happened at. Missing and "" stay distinct:
// on an edit the first keeps the stored time and the second clears it.
const occurredTimeSchema = z
  .string({ error: "Choose a valid time." })
  .trim()
  .refine((value) => value === "" || isTimeOfDay(value), "Choose a valid time.")
  .nullish()
  .transform((value) => (value === null ? "" : value));

// `latestTime` is the user's clock as "HH:mm" (latestTimeToday); without it
// the time isn't checked against now.
function checkNotLaterToday(today: string, latestTime: string | undefined) {
  return (value: { occurredOn: string; occurredTime?: string }, ctx: z.RefinementCtx) => {
    if (latestTime && value.occurredTime && value.occurredOn === today && value.occurredTime > latestTime) {
      ctx.addIssue({ code: "custom", message: FUTURE_TIME_MESSAGE, path: ["occurredTime"] });
    }
  };
}

// Control characters (tabs, newlines, NUL …) are removed, not rejected: a
// pasted bank narration is still a fine description.
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;

export const descriptionSchema = z
  .string()
  .transform((value) => value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim())
  .pipe(
    z
      .string()
      .max(FINANCE_LIMITS.maxDescription, `Keep the description under ${FINANCE_LIMITS.maxDescription} characters.`),
  )
  .nullish()
  .transform((value) => (value ? value : undefined));

const optionalRef = (schema: z.ZodString) =>
  z
    .union([schema, z.literal(""), z.null()])
    .optional()
    .transform((value) => (value ? value : undefined));

// An expense or an income: a top-level category and an optional subcategory.
function categorised(kind: "expense" | "income", today: string) {
  return z.object({
    kind: z.literal(kind),
    amount: amountSchema,
    occurredOn: occurredOnSchema(today),
    occurredTime: occurredTimeSchema,
    accountId: accountRef,
    categoryId: categoryRef,
    subcategoryId: optionalRef(subcategoryRef),
    description: descriptionSchema,
  });
}

// `amount` is paise once parsed. Adjustments aren't entered here: they come
// from reconcile (spec 3) and are edited through `adjustmentFields`.
export function transactionSchema(today: string, latestTime?: string) {
  return z.discriminatedUnion("kind", [
    categorised("expense", today),
    categorised("income", today),
    z
      .object({
        kind: z.literal("transfer"),
        amount: amountSchema,
        occurredOn: occurredOnSchema(today),
        occurredTime: occurredTimeSchema,
        accountId: accountRef,
        toAccountId: toAccountRef,
        description: descriptionSchema,
      })
      .refine((value) => value.accountId !== value.toAccountId, {
        message: "Choose two different accounts.",
        path: ["toAccountId"],
      }),
  ]).superRefine(checkNotLaterToday(today, latestTime));
}

// An adjustment's reduced form: a signed amount, a date and a note.
const adjustmentFields = (today: string) =>
  z.object({
    kind: z.literal("adjustment"),
    amount: z.string({ error: "Enter the amount." }).transform((value, ctx) => {
      const minor = parseMoneyInput(value, { allowNegative: true });
      if (minor === null || minor === 0) {
        ctx.addIssue({ code: "custom", message: "Enter a non-zero amount, negative for a decrease." });
        return z.NEVER;
      }
      if (Math.abs(minor) > FINANCE_LIMITS.maxAmountMinor) {
        ctx.addIssue({ code: "custom", message: "That amount is above ₹1 crore." });
        return z.NEVER;
      }
      return minor;
    }),
    occurredOn: occurredOnSchema(today),
    occurredTime: occurredTimeSchema,
    description: descriptionSchema,
  });

export function updateTransactionSchema(today: string, latestTime?: string) {
  return z.discriminatedUnion("kind", [
    categorised("expense", today).extend({ id: transactionIdSchema }),
    categorised("income", today).extend({ id: transactionIdSchema }),
    z
      .object({
        id: transactionIdSchema,
        kind: z.literal("transfer"),
        amount: amountSchema,
        occurredOn: occurredOnSchema(today),
        occurredTime: occurredTimeSchema,
        accountId: accountRef,
        toAccountId: toAccountRef,
        description: descriptionSchema,
      })
      .refine((value) => value.accountId !== value.toAccountId, {
        message: "Choose two different accounts.",
        path: ["toAccountId"],
      }),
    adjustmentFields(today).extend({ id: transactionIdSchema }),
  ]).superRefine(checkNotLaterToday(today, latestTime));
}

const idListSchema = z
  .array(transactionIdSchema, { error: "Select at least one transaction." })
  .min(1, "Select at least one transaction.")
  .max(200, "Select at most 200 transactions at a time.");

export const deleteTransactionsSchema = z.object({ ids: idListSchema });

// Bulk edit: a new category (with an optional subcategory) and/or account.
export const bulkUpdateTransactionsSchema = z
  .object({
    ids: idListSchema,
    categoryId: optionalRef(categoryRef),
    subcategoryId: optionalRef(subcategoryRef),
    accountId: optionalRef(accountRef),
  })
  .refine((value) => value.categoryId || value.accountId, { message: "Choose a category or an account to change." })
  .refine((value) => !value.subcategoryId || value.categoryId, {
    message: "Choose the category first.",
    path: ["subcategoryId"],
  });

export const undoDeleteSchema = z.object({
  token: z.string({ error: "Undo is no longer available." }).min(1, "Undo is no longer available."),
});

type WithMinor<T> = T extends unknown ? Omit<T, "amount"> & { amountMinor: number } : never;

// A parsed create or edit, ready for the mutation cores. `amountMinor` is
// paise (positive; signed for adjustments). Optional fields may be omitted by
// callers other than the actions (scripts, tests).
type Categorised = {
  kind: "expense" | "income";
  amountMinor: number;
  occurredOn: string;
  occurredTime?: string;
  accountId: string;
  categoryId: string;
  subcategoryId?: string;
  description?: string;
};
type Transfer = {
  kind: "transfer";
  amountMinor: number;
  occurredOn: string;
  occurredTime?: string;
  accountId: string;
  toAccountId: string;
  description?: string;
};
type Adjustment = {
  kind: "adjustment";
  amountMinor: number;
  occurredOn: string;
  occurredTime?: string;
  description?: string;
};

export type TransactionInput = Categorised | Transfer;
export type UpdateTransactionInput = (Categorised | Transfer | Adjustment) & { id: string };

// The schemas' output (`amount` in paise) → the cores' input.
export function toTransactionInput<T extends { amount: number }>(parsed: T): WithMinor<T> {
  const { amount, ...rest } = parsed;
  return { ...rest, amountMinor: amount } as WithMinor<T>;
}

export type BulkUpdateValues = {
  ids: string[];
  categoryId?: string;
  subcategoryId?: string;
  accountId?: string;
};

export function toFinanceFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in out)) out[key] = issue.message;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Accounts (spec 7 FT-ACCT-01)
// ---------------------------------------------------------------------------

export const nameSchema = z
  .string({ error: "Enter a name." })
  .trim()
  .min(1, "Enter a name.")
  .max(FINANCE_LIMITS.maxNameLength, `Keep the name under ${FINANCE_LIMITS.maxNameLength} characters.`)
  .refine((value) => normalizeFinanceName(value) !== "", "Use some letters or numbers in the name.");

const blankToNull = <T extends z.ZodType>(schema: T) =>
  z
    .union([schema, z.literal(""), z.null()])
    .optional()
    .transform((value) => (value === "" || value === undefined ? null : value));

// The opening balance as typed ("4,750", "-1200"); empty means ₹0. It may be
// negative (an overdrawn card).
const openingBalanceSchema = z
  .string({ error: "Enter the opening balance as an amount." })
  .nullish()
  .transform((value, ctx) => {
    if (value === null || value === undefined || value.trim() === "") return 0;
    const minor = parseMoneyInput(value, { allowNegative: true });
    if (minor === null) {
      ctx.addIssue({ code: "custom", message: "Enter the opening balance as an amount, like 4,750 or -1,200." });
      return z.NEVER;
    }
    if (Math.abs(minor) > FINANCE_LIMITS.maxAmountMinor) {
      ctx.addIssue({ code: "custom", message: "That balance is above ₹1 crore." });
      return z.NEVER;
    }
    return minor;
  });

const accountFields = {
  name: nameSchema,
  type: z.enum(ACCOUNT_TYPE_VALUES, { error: "Choose an account type." }),
  icon: blankToNull(z.string().trim().max(16, "Choose a shorter icon.")),
  color: blankToNull(z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid colour.")),
  openingBalance: openingBalanceSchema,
  // Empty = "from the account's first transaction".
  openingDate: blankToNull(z.string().trim().refine(isIsoDate, "Choose a valid date.")),
};

function toAccountValues(parsed: {
  name: string;
  type: (typeof ACCOUNT_TYPE_VALUES)[number];
  icon: string | null;
  color: string | null;
  openingBalance: number;
  openingDate: string | null;
}): AccountValues {
  const { openingBalance, ...rest } = parsed;
  return { ...rest, openingBalanceMinor: openingBalance };
}

export const accountSchema = z.object(accountFields).transform(toAccountValues);
export const updateAccountSchema = z
  .object({ id: idSchema, ...accountFields })
  .transform(({ id, ...rest }) => ({ id, ...toAccountValues(rest) }));

// What createAccountCore / updateAccountCore take.
export type AccountValues = {
  name: string;
  type: (typeof ACCOUNT_TYPE_VALUES)[number];
  icon: string | null;
  color: string | null;
  openingBalanceMinor: number;
  openingDate: string | null;
};
export type UpdateAccountValues = AccountValues & { id: string };

export const reorderAccountsSchema = z.object({
  orderedIds: z
    .array(idSchema, { error: "Choose the accounts to reorder." })
    .min(1, "Choose the accounts to reorder.")
    .max(200, "Too many accounts.")
    .refine((ids) => new Set(ids).size === ids.length, "Each account can appear once."),
});

export const accountIdSchema = z.object({ id: idSchema });

export const moveAccountTransactionsSchema = z.object({
  fromId: idSchema,
  toId: z.string({ error: "Choose the account to move them to." }).trim().min(1, "Choose the account to move them to.").pipe(idSchema),
});

// ---------------------------------------------------------------------------
// First-run setup (spec 11 FT-SET-01)
// ---------------------------------------------------------------------------

export const SETUP_MODE_VALUES = ["fresh", "import"] as const;
export type SetupMode = (typeof SETUP_MODE_VALUES)[number];
export const SETUP_MAX_ACCOUNTS = 12;

const setupAccountSchema = z
  .object({
    name: nameSchema,
    type: z.enum(ACCOUNT_TYPE_VALUES, { error: "Choose an account type." }),
    openingBalance: openingBalanceSchema,
    openingDate: z
      .string({ error: "Choose a date." })
      .trim()
      .refine(isIsoDate, "Choose a valid date."),
  })
  .transform(({ openingBalance, ...rest }) => ({ ...rest, openingBalanceMinor: openingBalance }));

// Accounts are ignored for the import path (it makes a "Bank" account itself),
// so they may be empty there; the fresh path needs at least one.
export const completeSetupSchema = z
  .object({
    mode: z.enum(SETUP_MODE_VALUES, { error: "Choose how to start." }),
    accounts: z
      .array(setupAccountSchema)
      .max(SETUP_MAX_ACCOUNTS, `Add up to ${SETUP_MAX_ACCOUNTS} accounts now. You can add more later.`)
      .default([]),
    // Index into `accounts`; the first one when omitted.
    defaultIndex: z.number().int().min(0).optional(),
    // categoryKey of every top-level default to keep; omitted = all of them.
    categoryKeys: z.array(z.string().max(120)).max(100).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.mode === "import") return;
    if (value.accounts.length === 0) {
      ctx.addIssue({ code: "custom", path: ["accounts"], message: "Add at least one account." });
      return;
    }
    const seen = new Set<string>();
    for (const [index, account] of value.accounts.entries()) {
      const key = normalizeFinanceName(account.name);
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: ["accounts", index, "name"],
          message: "Each account needs its own name.",
        });
      }
      seen.add(key);
    }
    if (value.defaultIndex !== undefined && value.defaultIndex >= value.accounts.length) {
      ctx.addIssue({ code: "custom", path: ["defaultIndex"], message: "Choose one of your accounts as the default." });
    }
  });

export type CompleteSetupValues = z.output<typeof completeSetupSchema>;

// ---------------------------------------------------------------------------
// Settings (spec 11 FT-SET-02)
// ---------------------------------------------------------------------------

export const updateSettingsSchema = z.object({
  defaultAccountId: z
    .string({ error: "Choose a default account." })
    .trim()
    .min(1, "Choose a default account.")
    .pipe(idSchema),
});
export type UpdateSettingsValues = z.output<typeof updateSettingsSchema>;

export const DELETE_ALL_CONFIRMATION = "DELETE";
export const deleteAllDataSchema = z.object({
  confirmation: z.literal(DELETE_ALL_CONFIRMATION, { error: `Type ${DELETE_ALL_CONFIRMATION} to confirm.` }),
});

// ---------------------------------------------------------------------------
// Categories (spec 11 FT-SET-03)
// ---------------------------------------------------------------------------

const categoryNameSchema = z
  .string({ error: "Enter a name." })
  .trim()
  .min(1, "Enter a name.")
  .max(FINANCE_LIMITS.maxNameLength, `Keep the name under ${FINANCE_LIMITS.maxNameLength} characters.`)
  .refine((value) => normalizeFinanceName(value) !== "", "Use some letters or numbers in the name.");

const categoryLook = {
  icon: blankToNull(z.string().trim().max(16, "Choose a shorter emoji.")),
  color: blankToNull(z.string().regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid colour.")),
};

const categoryKindSchema = z.enum(CATEGORY_KIND_VALUES, { error: "Choose Expense or Income." });
const optionalParentSchema = blankToNull(idSchema);

// A new category (no parent) or subcategory (parentId set; its kind is then
// always the parent's, so a mismatching kind is refused by the core).
export const categorySchema = z.object({
  kind: categoryKindSchema,
  parentId: optionalParentSchema,
  name: categoryNameSchema,
  ...categoryLook,
});
export type CategoryValues = z.output<typeof categorySchema>;

export const updateCategorySchema = z.object({ id: idSchema, name: categoryNameSchema, ...categoryLook });
export type UpdateCategoryValues = z.output<typeof updateCategorySchema>;

// The add dialog's "+ New category" chip: just a name under a kind (and parent).
export const inlineCategorySchema = z.object({
  kind: categoryKindSchema,
  parentId: optionalParentSchema,
  name: categoryNameSchema,
});
export type InlineCategoryValues = z.output<typeof inlineCategorySchema>;

export const categoryIdSchema = z.object({ id: idSchema });

export const mergeCategoriesSchema = z.object({
  fromId: idSchema,
  intoId: z
    .string({ error: "Choose the category to merge into." })
    .trim()
    .min(1, "Choose the category to merge into.")
    .pipe(idSchema),
  // The person has seen that budgets on both sides will be added together.
  confirmBudgets: z.boolean().optional().default(false),
});
export type MergeCategoriesValues = z.input<typeof mergeCategoriesSchema>;

export const previewMergeSchema = mergeCategoriesSchema.pick({ fromId: true, intoId: true });

export const reorderCategoriesSchema = z.object({
  orderedIds: z
    .array(idSchema, { error: "Choose the categories to reorder." })
    .min(1, "Choose the categories to reorder.")
    .max(200, "Too many categories.")
    .refine((ids) => new Set(ids).size === ids.length, "Each category can appear once."),
});

// ---------------------------------------------------------------------------
// Budgets (spec 8 FT-BUDGET-01)
// ---------------------------------------------------------------------------

export const BUDGET_SCOPE_VALUES = ["default", "month"] as const;
export type BudgetScope = (typeof BUDGET_SCOPE_VALUES)[number];

const budgetScopeSchema = z.enum(BUDGET_SCOPE_VALUES, { error: "Choose where the budget applies." });

const budgetMonthSchema = z
  .string({ error: "Choose a month." })
  .refine(isMonthKey, "Choose a valid month.")
  .transform((value) => value as MonthKey)
  .nullish();

// A default budget has no month; a month override needs one.
function requireMonthForOverride(
  value: { scope: BudgetScope; month?: MonthKey | null },
  ctx: z.RefinementCtx,
) {
  if (value.scope === "month" && !value.month) {
    ctx.addIssue({ code: "custom", message: "Choose a month for this budget.", path: ["month"] });
  }
}

// Which budget row: a category's default, or its override for one month.
export type BudgetTarget = { categoryId: string; scope: BudgetScope; month: MonthKey | null };
// What setBudgetCore takes: the target plus the amount in paise.
export type BudgetValues = BudgetTarget & { amountMinor: number };

function toBudgetTarget<T extends { categoryId: string; scope: BudgetScope; month?: MonthKey | null }>(
  parsed: T,
): BudgetTarget {
  return {
    categoryId: parsed.categoryId,
    scope: parsed.scope,
    month: parsed.scope === "month" ? (parsed.month ?? null) : null,
  };
}

export const setBudgetSchema = z
  .object({ categoryId: categoryRef, amount: amountSchema, scope: budgetScopeSchema, month: budgetMonthSchema })
  .superRefine(requireMonthForOverride)
  .transform((parsed): BudgetValues => ({ ...toBudgetTarget(parsed), amountMinor: parsed.amount }));

export const clearBudgetSchema = z
  .object({ categoryId: categoryRef, scope: budgetScopeSchema, month: budgetMonthSchema })
  .superRefine(requireMonthForOverride)
  .transform((parsed): BudgetTarget => toBudgetTarget(parsed));

// Copy last month's effective budgets into `month` as overrides. Without
// `overwrite` the core refuses when an override would change.
const monthRequired = z
  .string({ error: "Choose a month." })
  .refine(isMonthKey, "Choose a valid month.")
  .transform((value) => value as MonthKey);

export const copyBudgetsSchema = z.object({ month: monthRequired, overwrite: z.boolean().optional() });
export const promoteBudgetsSchema = z.object({ month: monthRequired });

// "Edit all": many amounts in one save. Blank rows are not sent.
export const bulkBudgetsSchema = z
  .object({
    scope: budgetScopeSchema,
    month: budgetMonthSchema,
    items: z
      .array(z.object({ categoryId: categoryRef, amount: amountSchema }), { error: "Enter at least one amount." })
      .min(1, "Enter at least one amount.")
      .max(200, "Too many categories.")
      .refine((items) => new Set(items.map((item) => item.categoryId)).size === items.length, "Each category can appear once."),
  })
  .superRefine(requireMonthForOverride)
  .transform((parsed) => ({
    scope: parsed.scope,
    month: parsed.scope === "month" ? (parsed.month ?? null) : null,
    items: parsed.items.map((item) => ({ categoryId: item.categoryId, amountMinor: item.amount })),
  }));

export type BulkBudgetValues = {
  scope: BudgetScope;
  month: MonthKey | null;
  items: { categoryId: string; amountMinor: number }[];
};

// ---------------------------------------------------------------------------
// Import (spec 12). The decisions payload is validated beside the importer; it
// is re-exported so this file lists every finance input schema.
// ---------------------------------------------------------------------------

export { importDecisionsSchema } from "@/lib/finance/import/decisions-schema";
