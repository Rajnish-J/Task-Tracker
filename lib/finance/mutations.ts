// Finance write path. Each *Core takes the user id from its caller (server
// actions read it from the session, never from the form) and scopes every
// statement to it. Failures are FinanceValidationErrors.

import { and, eq, inArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeBudgets,
  financeCategories,
  financeCategoryMappings,
  financeImportBatches,
  financeRecurringOccurrences,
  financeRecurringRules,
  financeSettings,
  financeTransactions,
} from "@/lib/db/finance-schema";
import { planCopy, previousMonthOf, resolveBudgets, type CopyPlan } from "@/lib/finance/budgets";
import { getBudgetRows, getExpenseCategories } from "@/lib/finance/budget-queries";
import { seedDefaultCategories } from "@/lib/finance/default-categories";
import { FinanceValidationError, financeFieldError } from "@/lib/finance/errors";
import {
  assertCategoryMatchesKind,
  assertNotArchived,
  assertOpeningDateBeforeFirstTxn,
  assertOwnedAccounts,
  assertSubcategoryOf,
  assertTopLevelCategory,
  assertAmountInRange,
} from "@/lib/finance/rules";
import { getAccountBalancesForUser, getLedgerAccounts, type LedgerExecutor } from "@/lib/finance/ledger-queries";
import { formatMoney } from "@/lib/finance/money";
import { userCipher, type FieldCipher } from "@/lib/security/cipher";
import { compareMonths, currentMonth, type MonthKey } from "@/lib/finance/month";
import { isPostableDifference, reconcileDifference } from "@/lib/finance/reconcile";
import { dueAutoOccurrences, dueDateIn, isDueMonth } from "@/lib/finance/recurring";
import { getRecurringOccurrences, getRecurringRules } from "@/lib/finance/recurring-queries";
import { normalizeFinanceName } from "@/lib/finance/text";
import { nextOccurredAt } from "@/lib/finance/transaction-time";
import type {
  AccountValues,
  BudgetTarget,
  BudgetValues,
  BulkBudgetValues,
  BulkUpdateValues,
  CompleteSetupValues,
  OccurrenceValues,
  PostOccurrenceValues,
  ReconcilePreviewValues,
  ReconcileValues,
  RuleInput,
  RuleTargetValues,
  TransactionInput,
  UpdateAccountValues,
  UpdateRuleInput,
  UpdateSettingsValues,
  UpdateTransactionInput,
} from "@/lib/finance/schemas";
import type { DeletedTransaction } from "@/lib/finance/undo-token";

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Serialises a user's balance-changing writes, so two reconciles can't both
// read the same computed balance and post twice.
export async function lockUserLedger(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`finance-ledger:${userId}`}))`);
}

// The account, checked for reconciling on `onDate`: the user's own, not
// archived, and the date not before its opening date.
async function loadReconcilableAccount(executor: LedgerExecutor, userId: string, accountId: string, onDate: string) {
  const [account] = await executor
    .select({
      id: financeAccounts.id,
      name: financeAccounts.name,
      nameEnc: financeAccounts.nameEnc,
      openingDate: financeAccounts.openingDate,
      archivedAt: financeAccounts.archivedAt,
    })
    .from(financeAccounts)
    .where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)));
  if (!account) throw new FinanceValidationError("not_found", "That account no longer exists.");
  if (account.archivedAt) {
    throw new FinanceValidationError("invalid", "Archived accounts can't be reconciled. Restore it first.");
  }
  if (account.openingDate && onDate < account.openingDate) {
    throw financeFieldError("invalid", "onDate", "Choose a date on or after the account's opening date.");
  }
  return { ...account, name: openAccountName(await userCipher(userId), account) };
}

async function balanceAtEndOf(executor: LedgerExecutor, userId: string, accountId: string, onDate: string) {
  const balances = await getAccountBalancesForUser(executor, userId, onDate, [accountId]);
  return balances[accountId] ?? 0;
}

export type ReconcilePreview = { computedMinor: number };

// The computed balance at the end of `onDate`, for the dialog to show before
// the user confirms.
export async function previewReconcileCore(userId: string, values: ReconcilePreviewValues): Promise<ReconcilePreview> {
  await loadReconcilableAccount(db, userId, values.accountId, values.onDate);
  return { computedMinor: await balanceAtEndOf(db, userId, values.accountId, values.onDate) };
}

export type ReconcileResult = {
  computedMinor: number;
  actualMinor: number;
  differenceMinor: number;
  // The adjustment posted, or null when the balance already matched.
  transactionId: string | null;
};

// Posts an `adjustment` for actual − computed, dated `onDate`, so the
// account's balance at the end of that day equals the entered value. Posts
// nothing when they already match. `today` bounds the date (the schema
// checks it too).
export async function reconcileAccountCore(
  userId: string,
  values: ReconcileValues,
  today: string,
): Promise<ReconcileResult> {
  if (values.onDate > today) {
    throw financeFieldError("invalid", "onDate", "The date can't be in the future.");
  }
  const cipher = await userCipher(userId);
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await loadReconcilableAccount(tx, userId, values.accountId, values.onDate);
    const computedMinor = await balanceAtEndOf(tx, userId, values.accountId, values.onDate);
    const differenceMinor = reconcileDifference(computedMinor, values.actualBalanceMinor);
    const result = { computedMinor, actualMinor: values.actualBalanceMinor, differenceMinor };
    if (differenceMinor === 0) return { ...result, transactionId: null };
    if (!isPostableDifference(differenceMinor)) {
      throw financeFieldError(
        "limit",
        "actualBalanceMinor",
        "The difference is above ₹1 crore. Check the amount, or record the missing transactions instead.",
      );
    }
    const reconcileNote = values.note ?? `Balance reconciled to ${formatMoney(values.actualBalanceMinor)}`;
    const [inserted] = await tx
      .insert(financeTransactions)
      .values({
        userId,
        kind: "adjustment",
        accountId: values.accountId,
        amountMinor: differenceMinor,
        amountMinorEnc: cipher.number(TXN, "amountMinor", differenceMinor),
        occurredOn: values.onDate,
        description: reconcileNote,
        descriptionEnc: cipher.text(TXN, "description", reconcileNote),
      })
      .returning({ id: financeTransactions.id });
    return { ...result, transactionId: inserted.id };
  });
}

// ---------------------------------------------------------------------------
// Recurring due items (spec 9 FT-RECUR-02: post and skip)
// ---------------------------------------------------------------------------

// Amounts are stored encrypted beside the plaintext column (AND-SEC-03): every
// write fills both, every read of a row prefers the ciphertext.
const TXN = "FinanceTransaction";
const RULE = "FinanceRecurringRule";
function openAmount<T extends { amountMinor: number; amountMinorEnc: string | null }>(
  c: FieldCipher,
  table: string,
  row: T,
): T {
  return { ...row, amountMinor: c.openNumber(table, "amountMinor", row.amountMinorEnc, row.amountMinor) ?? row.amountMinor };
}

// A transaction or rule row with its amount and description opened.
function openTxn<T extends { amountMinor: number; amountMinorEnc: string | null; description: string | null; descriptionEnc: string | null }>(
  c: FieldCipher,
  table: string,
  row: T,
): T {
  return { ...openAmount(c, table, row), description: c.openText(table, "description", row.descriptionEnc, row.description) };
}

const ACCOUNT = "FinanceAccount";
const openAccountName = (c: FieldCipher, row: { name: string; nameEnc: string | null }) =>
  c.openText(ACCOUNT, "name", row.nameEnc, row.name) ?? row.name;

const ALREADY_HANDLED = "This item was already posted or skipped.";

// The rule, checked for acting on `month`: the user's own, not paused, and
// the month one it is due in as of `today`.
async function loadDueRule(tx: Tx, userId: string, values: OccurrenceValues, today: string) {
  const [rule] = await tx
    .select()
    .from(financeRecurringRules)
    .where(and(eq(financeRecurringRules.id, values.ruleId), eq(financeRecurringRules.userId, userId)));
  if (!rule) throw new FinanceValidationError("not_found", "That recurring item no longer exists.");
  if (rule.pausedAt) throw new FinanceValidationError("invalid", "This recurring item is paused. Resume it first.");
  if (!isDueMonth(rule, values.month, today)) {
    throw new FinanceValidationError("invalid", "This item isn't due yet.");
  }
  return openTxn(await userCipher(userId), RULE, rule);
}

// Claims the (rule, month) slot. Returns the occurrence id, or throws when
// another request (a double click, a second tab) already claimed it.
async function claimOccurrence(
  tx: Tx,
  userId: string,
  values: OccurrenceValues,
  status: "posted" | "skipped",
): Promise<string> {
  const [occurrence] = await tx
    .insert(financeRecurringOccurrences)
    .values({ userId, ruleId: values.ruleId, month: `${values.month}-01`, status })
    .onConflictDoNothing({ target: [financeRecurringOccurrences.ruleId, financeRecurringOccurrences.month] })
    .returning({ id: financeRecurringOccurrences.id });
  if (!occurrence) throw new FinanceValidationError("invalid", ALREADY_HANDLED);
  return occurrence.id;
}

type RuleTemplate = Pick<
  typeof financeRecurringRules.$inferSelect,
  "id" | "kind" | "accountId" | "toAccountId" | "categoryId" | "subcategoryId" | "description" | "dayOfMonth"
>;

// Posts the rule's transaction for `month`, dated on its due day, and links
// the claimed occurrence to it. Returns the transaction id.
async function insertRuleTransaction(
  tx: Tx,
  userId: string,
  rule: RuleTemplate,
  occurrenceId: string,
  month: MonthKey,
  amountMinor: number,
): Promise<string> {
  const cipher = await userCipher(userId);
  const [inserted] = await tx
    .insert(financeTransactions)
    .values({
      userId,
      kind: rule.kind,
      accountId: rule.accountId,
      toAccountId: rule.toAccountId,
      categoryId: rule.categoryId,
      subcategoryId: rule.subcategoryId,
      amountMinor,
      amountMinorEnc: cipher.number(TXN, "amountMinor", amountMinor),
      occurredOn: dueDateIn(month, rule.dayOfMonth),
      description: rule.description,
      descriptionEnc: cipher.text(TXN, "description", rule.description),
      recurringRuleId: rule.id,
    })
    .returning({ id: financeTransactions.id });
  await tx
    .update(financeRecurringOccurrences)
    .set({ transactionId: inserted.id })
    .where(and(eq(financeRecurringOccurrences.id, occurrenceId), eq(financeRecurringOccurrences.userId, userId)));
  return inserted.id;
}

export type PostOccurrenceResult = { transactionId: string; amountMinor: number; occurredOn: string };

// Posts a due item: one transaction from the rule's template (the amount may
// be overridden), dated on the month's due day, plus its `posted` occurrence,
// in one DB transaction. Posting the same (rule, month) twice posts once.
export async function postOccurrenceCore(
  userId: string,
  values: PostOccurrenceValues,
  today: string,
): Promise<PostOccurrenceResult> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const rule = await loadDueRule(tx, userId, values, today);
    const accountIds = [rule.accountId, rule.toAccountId].filter((id): id is string => id !== null);
    const accounts = await tx
      .select({ id: financeAccounts.id, archivedAt: financeAccounts.archivedAt })
      .from(financeAccounts)
      .where(and(eq(financeAccounts.userId, userId), inArray(financeAccounts.id, accountIds)));
    if (accounts.length !== accountIds.length) {
      throw new FinanceValidationError("not_found", "The item's account no longer exists.");
    }
    if (accounts.some((account) => account.archivedAt)) {
      throw new FinanceValidationError("archived", "The item's account is archived. Restore it or edit the item first.");
    }

    const occurrenceId = await claimOccurrence(tx, userId, values, "posted");
    const amountMinor = values.amountMinor ?? rule.amountMinor;
    assertAmountInRange("transaction", amountMinor);
    const occurredOn = dueDateIn(values.month, rule.dayOfMonth);
    const transactionId = await insertRuleTransaction(tx, userId, rule, occurrenceId, values.month, amountMinor);
    return { transactionId, amountMinor, occurredOn };
  });
}

// Posts every due item of the user's auto-mode rules (spec 9 FT-RECUR-02),
// missed months included. Safe to run any number of times and from any number
// of requests at once: the ledger lock serialises them and the (rule, month)
// claim posts each item once. A cheap read first, so the usual call (nothing
// due) opens no write transaction. Returns how many items were posted.
export async function generateAutoOccurrencesCore(userId: string, today: string): Promise<number> {
  const pending = async (executor: LedgerExecutor) => {
    const [rules, occurrences] = await Promise.all([
      getRecurringRules(executor, userId),
      getRecurringOccurrences(executor, userId),
    ]);
    return { rules, due: dueAutoOccurrences(rules, occurrences, today) };
  };
  if ((await pending(db)).due.length === 0) return 0;

  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const { rules, due } = await pending(tx);
    const byId = new Map(rules.map((rule) => [rule.id, rule]));
    let posted = 0;
    for (const item of due) {
      const rule = byId.get(item.ruleId)!;
      const [claimed] = await tx
        .insert(financeRecurringOccurrences)
        .values({ userId, ruleId: rule.id, month: `${item.month}-01`, status: "posted" })
        .onConflictDoNothing({ target: [financeRecurringOccurrences.ruleId, financeRecurringOccurrences.month] })
        .returning({ id: financeRecurringOccurrences.id });
      if (!claimed) continue;
      await insertRuleTransaction(tx, userId, rule, claimed.id, item.month, rule.amountMinor);
      posted += 1;
    }
    return posted;
  });
}

// Skips a due item: a `skipped` occurrence, so it stops being due.
export async function skipOccurrenceCore(userId: string, values: OccurrenceValues, today: string): Promise<void> {
  await db.transaction(async (tx) => {
    await loadDueRule(tx, userId, values, today);
    await claimOccurrence(tx, userId, values, "skipped");
  });
}

// ---------------------------------------------------------------------------
// Recurring rules (spec 9 FT-RECUR-01)
// ---------------------------------------------------------------------------

const RULE_GONE = "That recurring item no longer exists.";

// A transfer must go between two different accounts. The schema checks it
// too; the core keeps the database constraint from being the first to say so.
function assertRuleShape(input: RuleInput): void {
  if (input.kind === "transfer" && input.toAccountId === input.accountId) {
    throw financeFieldError("invalid", "toAccountId", "Choose two different accounts.");
  }
}

function ruleValues(input: RuleInput, cipher: FieldCipher) {
  assertAmountInRange("recurring", input.amountMinor);
  const transfer = input.kind === "transfer";
  return {
    kind: input.kind,
    accountId: input.accountId,
    toAccountId: transfer ? input.toAccountId : null,
    categoryId: transfer ? null : input.categoryId,
    subcategoryId: transfer ? null : (input.subcategoryId ?? null),
    amountMinor: input.amountMinor,
    amountMinorEnc: cipher.number(RULE, "amountMinor", input.amountMinor),
    description: input.description ?? null,
    descriptionEnc: cipher.text(RULE, "description", input.description),
    dayOfMonth: input.dayOfMonth,
    startMonth: `${input.startMonth}-01`,
    endMonth: input.endMonth ? `${input.endMonth}-01` : null,
    mode: input.mode,
  };
}

async function loadRule(tx: Tx, userId: string, id: string) {
  const [rule] = await tx
    .select()
    .from(financeRecurringRules)
    .where(and(eq(financeRecurringRules.id, id), eq(financeRecurringRules.userId, userId)));
  if (!rule) throw new FinanceValidationError("not_found", RULE_GONE);
  return openTxn(await userCipher(userId), RULE, rule);
}

// Adds a monthly rule. Returns the new id.
export async function createRuleCore(userId: string, input: RuleInput): Promise<{ id: string }> {
  const cipher = await userCipher(userId);
  return db.transaction(async (tx) => {
    assertRuleShape(input);
    await lockUserLedger(tx, userId);
    await assertReferences(tx, userId, input);
    const [inserted] = await tx
      .insert(financeRecurringRules)
      .values({ userId, ...ruleValues(input, cipher) })
      .returning({ id: financeRecurringRules.id });
    return { id: inserted.id };
  });
}

// Edits a rule. What it already posted is never touched: those transactions
// keep their own amount, date and category.
export async function updateRuleCore(userId: string, input: UpdateRuleInput): Promise<{ id: string }> {
  const cipher = await userCipher(userId);
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    assertRuleShape(input);
    const existing = await loadRule(tx, userId, input.id);
    await assertReferences(tx, userId, input, existing);
    await tx
      .update(financeRecurringRules)
      .set(ruleValues(input, cipher))
      .where(and(eq(financeRecurringRules.id, existing.id), eq(financeRecurringRules.userId, userId)));
    return { id: existing.id };
  });
}

// Stops a rule producing items. Nothing already posted changes.
export async function pauseRuleCore(userId: string, values: RuleTargetValues): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const rule = await loadRule(tx, userId, values.id);
    if (rule.pausedAt) return;
    await tx
      .update(financeRecurringRules)
      .set({ pausedAt: new Date() })
      .where(and(eq(financeRecurringRules.id, rule.id), eq(financeRecurringRules.userId, userId)));
  });
}

// Resumes a paused rule from the current month: months missed while it was
// paused are not back-filled.
export async function resumeRuleCore(userId: string, values: RuleTargetValues, today: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const rule = await loadRule(tx, userId, values.id);
    if (!rule.pausedAt) return;
    const thisMonth = currentMonth(today);
    const startMonth =
      compareMonths(rule.startMonth.slice(0, 7) as MonthKey, thisMonth) < 0 ? `${thisMonth}-01` : rule.startMonth;
    await tx
      .update(financeRecurringRules)
      .set({ pausedAt: null, startMonth })
      .where(and(eq(financeRecurringRules.id, rule.id), eq(financeRecurringRules.userId, userId)));
  });
}

// Deletes a rule and its occurrence rows. The transactions it posted stay,
// with their recurring link cleared (the foreign key's ON DELETE SET NULL).
export async function deleteRuleCore(userId: string, values: RuleTargetValues): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const rule = await loadRule(tx, userId, values.id);
    await tx.delete(financeRecurringRules).where(and(eq(financeRecurringRules.id, rule.id), eq(financeRecurringRules.userId, userId)));
  });
}

// ---------------------------------------------------------------------------
// Transactions (spec 5 FT-TXN-01)
// ---------------------------------------------------------------------------

const TXN_GONE = "This transaction no longer exists.";

type TransactionRow = typeof financeTransactions.$inferSelect;

// The accounts and categories a write points at, checked in one place so add,
// edit and bulk edit share the rules: everything belongs to `userId`, nothing
// is archived (unless the row being edited already uses it), the category's
// kind is the transaction's kind and the subcategory sits under the category.
// Another user's id reads exactly like a missing one ("not found").
async function assertReferences(
  executor: LedgerExecutor,
  userId: string,
  refs: {
    kind: "income" | "expense" | "transfer" | "adjustment";
    accountId?: string;
    toAccountId?: string;
    categoryId?: string;
    subcategoryId?: string;
  },
  existing?: Pick<TransactionRow, "accountId" | "toAccountId" | "categoryId" | "subcategoryId">,
): Promise<void> {
  const accountIds = [refs.accountId, refs.toAccountId].filter((id): id is string => !!id);
  if (accountIds.length > 0) {
    const found = await executor
      .select({ id: financeAccounts.id, archivedAt: financeAccounts.archivedAt })
      .from(financeAccounts)
      .where(and(eq(financeAccounts.userId, userId), inArray(financeAccounts.id, accountIds)));
    const wanted = [
      ["accountId", refs.accountId],
      ["toAccountId", refs.toAccountId],
    ] as const;
    const byId = assertOwnedAccounts(found, wanted);
    for (const [field, id] of wanted) {
      if (!id) continue;
      const alreadyUsed = id === existing?.accountId || id === existing?.toAccountId;
      assertNotArchived(byId.get(id)!, { field, noun: "account", forNew: !alreadyUsed });
    }
  }

  if (refs.kind !== "income" && refs.kind !== "expense") return;
  const categoryIds = [refs.categoryId, refs.subcategoryId].filter((id): id is string => !!id);
  if (categoryIds.length === 0) return;
  const found = await executor
    .select({
      id: financeCategories.id,
      kind: financeCategories.kind,
      parentId: financeCategories.parentId,
      archivedAt: financeCategories.archivedAt,
    })
    .from(financeCategories)
    .where(and(eq(financeCategories.userId, userId), inArray(financeCategories.id, categoryIds)));
  const byId = new Map(found.map((category) => [category.id, category]));
  for (const [field, id] of [
    ["categoryId", refs.categoryId],
    ["subcategoryId", refs.subcategoryId],
  ] as const) {
    if (!id) continue;
    const category = byId.get(id);
    if (!category) throw financeFieldError("not_found", field, "Category not found.");
    assertCategoryMatchesKind(category, refs.kind, field);
    const alreadyUsed = id === existing?.categoryId || id === existing?.subcategoryId;
    assertNotArchived(category, { field, noun: "category", forNew: !alreadyUsed });
    if (field === "categoryId") assertTopLevelCategory(category, field);
    else assertSubcategoryOf(category, refs.categoryId, field);
  }
}

const sameInstant = (a: Date | null, b: Date | null) => (a?.getTime() ?? null) === (b?.getTime() ?? null);

// `storedAt` is the time the row being edited already has.
function insertValues(userId: string, input: TransactionInput, cipher: FieldCipher, storedAt: Date | null = null) {
  assertAmountInRange("transaction", input.amountMinor);
  return {
    userId,
    kind: input.kind,
    accountId: input.accountId,
    amountMinor: input.amountMinor,
    amountMinorEnc: cipher.number(TXN, "amountMinor", input.amountMinor),
    occurredOn: input.occurredOn,
    occurredAt: nextOccurredAt(storedAt, input.occurredOn, input.occurredTime),
    description: input.description ?? null,
    descriptionEnc: cipher.text(TXN, "description", input.description),
    toAccountId: input.kind === "transfer" ? input.toAccountId : null,
    categoryId: input.kind === "transfer" ? null : input.categoryId,
    subcategoryId: input.kind === "transfer" ? null : (input.subcategoryId ?? null),
  };
}

// Adds an expense, income or transfer. Returns the new id.
export async function createTransactionCore(userId: string, input: TransactionInput): Promise<{ id: string }> {
  const cipher = await userCipher(userId);
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await assertReferences(tx, userId, input);
    const [inserted] = await tx
      .insert(financeTransactions)
      .values(insertValues(userId, input, cipher))
      .returning({ id: financeTransactions.id });
    return { id: inserted.id };
  });
}

export type UpdateTransactionResult = { id: string; changed: boolean };

// Edits every field of one transaction, including its kind (expense ↔ income
// ↔ transfer). An adjustment keeps its kind and edits amount, date, time and note
// only. Imported rows stay in their batch but lose their fingerprint, so a
// re-import doesn't treat them as the same row. A save that changes nothing
// writes nothing.
export async function updateTransactionCore(
  userId: string,
  input: UpdateTransactionInput,
): Promise<UpdateTransactionResult> {
  const cipher = await userCipher(userId);
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const [stored] = await tx
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.id, input.id), eq(financeTransactions.userId, userId)));
    if (!stored) throw new FinanceValidationError("not_found", TXN_GONE);
    const existing = openTxn(cipher, TXN, stored);
    if ((existing.kind === "adjustment") !== (input.kind === "adjustment")) {
      throw new FinanceValidationError("invalid", "A balance adjustment can't be changed into another kind.");
    }

    if (input.kind === "adjustment") {
      assertAmountInRange("adjustment", input.amountMinor);
      const next = {
        amountMinor: input.amountMinor,
        occurredOn: input.occurredOn,
        occurredAt: nextOccurredAt(existing.occurredAt, input.occurredOn, input.occurredTime),
        description: input.description ?? null,
      };
      if (
        next.amountMinor === existing.amountMinor &&
        next.occurredOn === existing.occurredOn &&
        sameInstant(next.occurredAt, existing.occurredAt) &&
        next.description === existing.description
      ) {
        return { id: existing.id, changed: false };
      }
      await tx
        .update(financeTransactions)
        .set({
          ...next,
          amountMinorEnc: cipher.number(TXN, "amountMinor", next.amountMinor),
          descriptionEnc: cipher.text(TXN, "description", next.description),
          importFingerprint: null,
          importFingerprintBlind: null,
        })
        .where(and(eq(financeTransactions.id, existing.id), eq(financeTransactions.userId, userId)));
      return { id: existing.id, changed: true };
    }

    await assertReferences(tx, userId, input, existing);
    const next = insertValues(userId, input, cipher, existing.occurredAt);
    const unchanged =
      next.kind === existing.kind &&
      next.accountId === existing.accountId &&
      next.toAccountId === existing.toAccountId &&
      next.categoryId === existing.categoryId &&
      next.subcategoryId === existing.subcategoryId &&
      next.amountMinor === existing.amountMinor &&
      next.occurredOn === existing.occurredOn &&
      sameInstant(next.occurredAt, existing.occurredAt) &&
      next.description === existing.description;
    if (unchanged) return { id: existing.id, changed: false };
    await tx
      .update(financeTransactions)
      .set({ ...next, importFingerprint: null, importFingerprintBlind: null })
      .where(and(eq(financeTransactions.id, existing.id), eq(financeTransactions.userId, userId)));
    return { id: existing.id, changed: true };
  });
}

// `importFingerprint` in a snapshot is the stored (blind) fingerprint: the
// plaintext fingerprint is guessable and is going away (AND-SEC-04).
function toSnapshot(row: TransactionRow, occurrenceId: string | null, cipher: FieldCipher): DeletedTransaction {
  return {
    id: row.id,
    kind: row.kind as DeletedTransaction["kind"],
    accountId: row.accountId,
    toAccountId: row.toAccountId,
    categoryId: row.categoryId,
    subcategoryId: row.subcategoryId,
    amountMinor: row.amountMinor,
    occurredOn: row.occurredOn,
    occurredAt: row.occurredAt ? row.occurredAt.toISOString() : null,
    description: row.description,
    recurringRuleId: row.recurringRuleId,
    importBatchId: row.importBatchId,
    importFingerprint:
      row.importFingerprintBlind ??
      (row.importFingerprint ? cipher.blind(TXN, "importFingerprintBlind", row.importFingerprint) : null),
    createdAt: row.createdAt.toISOString(),
    occurrenceId,
  };
}

// Hard-deletes the user's transactions among `ids`, in one DB transaction, and
// returns what was deleted so the caller can seal an undo token. A recurring
// item's occurrence is marked `skipped` rather than left pointing at nothing.
// Ids that are already gone are ignored; none found at all is "not found".
export async function deleteTransactionsCore(userId: string, ids: string[]): Promise<DeletedTransaction[]> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const unique = [...new Set(ids)];
    const rows = await tx
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.userId, userId), inArray(financeTransactions.id, unique)));
    if (rows.length === 0) throw new FinanceValidationError("not_found", TXN_GONE);
    const cipher = await userCipher(userId);
    const occurrences = await tx
      .select({ id: financeRecurringOccurrences.id, transactionId: financeRecurringOccurrences.transactionId })
      .from(financeRecurringOccurrences)
      .where(
        and(
          eq(financeRecurringOccurrences.userId, userId),
          inArray(
            financeRecurringOccurrences.transactionId,
            rows.map((row) => row.id),
          ),
        ),
      );
    const occurrenceByTransaction = new Map(occurrences.map((o) => [o.transactionId, o.id]));
    if (occurrences.length > 0) {
      await tx
        .update(financeRecurringOccurrences)
        .set({ status: "skipped" })
        .where(
          and(
            eq(financeRecurringOccurrences.userId, userId),
            inArray(
              financeRecurringOccurrences.id,
              occurrences.map((o) => o.id),
            ),
          ),
        );
    }
    await tx.delete(financeTransactions).where(
      and(
        eq(financeTransactions.userId, userId),
        inArray(
          financeTransactions.id,
          rows.map((row) => row.id),
        ),
      ),
    );
    return rows.map((row) => toSnapshot(openTxn(cipher, TXN, row), occurrenceByTransaction.get(row.id) ?? null, cipher));
  });
}

export type RestoreResult = { restored: number; skipped: number };

// Puts deleted rows back with their original ids (ON CONFLICT (id) DO NOTHING,
// so a repeated undo restores nothing twice). A row whose account or category
// was deleted in the meantime is skipped and counted; a recurring rule or
// import batch that is gone just drops that link.
export async function restoreTransactionsCore(userId: string, rows: DeletedTransaction[]): Promise<RestoreResult> {
  const cipher = await userCipher(userId);
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const pick = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => v !== null))];
    const exists = async (table: typeof financeAccounts | typeof financeCategories, ids: string[]) => {
      if (ids.length === 0) return new Set<string>();
      const found = await tx
        .select({ id: table.id })
        .from(table)
        .where(and(eq(table.userId, userId), inArray(table.id, ids)));
      return new Set(found.map((row) => row.id));
    };
    const accounts = await exists(financeAccounts, pick(rows.flatMap((r) => [r.accountId, r.toAccountId])));
    const categories = await exists(financeCategories, pick(rows.flatMap((r) => [r.categoryId, r.subcategoryId])));
    const ruleIds = pick(rows.map((r) => r.recurringRuleId));
    const rules = new Set(
      ruleIds.length === 0
        ? []
        : (
            await tx
              .select({ id: financeRecurringRules.id })
              .from(financeRecurringRules)
              .where(and(eq(financeRecurringRules.userId, userId), inArray(financeRecurringRules.id, ruleIds)))
          ).map((row) => row.id),
    );
    const batchIds = pick(rows.map((r) => r.importBatchId));
    const batches = new Set(
      batchIds.length === 0
        ? []
        : (
            await tx
              .select({ id: financeImportBatches.id })
              .from(financeImportBatches)
              .where(and(eq(financeImportBatches.userId, userId), inArray(financeImportBatches.id, batchIds)))
          ).map((row) => row.id),
    );

    const restorable = rows.filter(
      (row) =>
        accounts.has(row.accountId) &&
        (row.toAccountId === null || accounts.has(row.toAccountId)) &&
        (row.categoryId === null || categories.has(row.categoryId)) &&
        (row.subcategoryId === null || categories.has(row.subcategoryId)),
    );
    let restored = 0;
    if (restorable.length > 0) {
      const inserted = await tx
        .insert(financeTransactions)
        .values(
          restorable.map((row) => ({
            id: row.id,
            userId,
            kind: row.kind,
            accountId: row.accountId,
            toAccountId: row.toAccountId,
            categoryId: row.categoryId,
            subcategoryId: row.subcategoryId,
            amountMinor: row.amountMinor,
            amountMinorEnc: cipher.number(TXN, "amountMinor", row.amountMinor),
            occurredOn: row.occurredOn,
            occurredAt: row.occurredAt ? new Date(row.occurredAt) : null,
            description: row.description,
            descriptionEnc: cipher.text(TXN, "description", row.description),
            recurringRuleId: row.recurringRuleId && rules.has(row.recurringRuleId) ? row.recurringRuleId : null,
            importBatchId: row.importBatchId && batches.has(row.importBatchId) ? row.importBatchId : null,
            importFingerprintBlind: row.importFingerprint,
            createdAt: new Date(row.createdAt),
          })),
        )
        .onConflictDoNothing({ target: financeTransactions.id })
        .returning({ id: financeTransactions.id });
      restored = inserted.length;
      for (const row of restorable) {
        if (!row.occurrenceId) continue;
        await tx
          .update(financeRecurringOccurrences)
          .set({ status: "posted", transactionId: row.id })
          .where(
            and(
              eq(financeRecurringOccurrences.id, row.occurrenceId),
              eq(financeRecurringOccurrences.userId, userId),
              eq(financeRecurringOccurrences.status, "skipped"),
            ),
          );
      }
    }
    return { restored, skipped: rows.length - restorable.length };
  });
}

// Changes the category and/or account of several transactions at once, with
// the same ownership and kind checks as a single edit. A category change
// needs every selected row to be an expense/income of the category's kind.
export async function bulkUpdateTransactionsCore(userId: string, patch: BulkUpdateValues): Promise<{ updated: number }> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const ids = [...new Set(patch.ids)];
    const rows = await tx
      .select()
      .from(financeTransactions)
      .where(and(eq(financeTransactions.userId, userId), inArray(financeTransactions.id, ids)));
    if (rows.length === 0) throw new FinanceValidationError("not_found", TXN_GONE);

    const set: Partial<typeof financeTransactions.$inferInsert> = {};
    if (patch.categoryId) {
      const [category] = await tx
        .select({ kind: financeCategories.kind })
        .from(financeCategories)
        .where(and(eq(financeCategories.id, patch.categoryId), eq(financeCategories.userId, userId)));
      if (!category) throw financeFieldError("not_found", "categoryId", "Category not found.");
      const kind = category.kind as "income" | "expense";
      if (rows.some((row) => row.kind !== kind)) {
        throw financeFieldError(
          "invalid",
          "categoryId",
          `That is ${kind === "income" ? "an income" : "an expense"} category. Select only ${kind} transactions to use it.`,
        );
      }
      await assertReferences(tx, userId, { kind, categoryId: patch.categoryId, subcategoryId: patch.subcategoryId });
      set.categoryId = patch.categoryId;
      set.subcategoryId = patch.subcategoryId ?? null;
    }
    if (patch.accountId) {
      await assertReferences(tx, userId, { kind: "adjustment", accountId: patch.accountId });
      if (rows.some((row) => row.toAccountId === patch.accountId)) {
        throw financeFieldError("invalid", "accountId", "A transfer can't start and end in the same account.");
      }
      set.accountId = patch.accountId;
    }
    await tx
      .update(financeTransactions)
      .set(set)
      .where(
        and(
          eq(financeTransactions.userId, userId),
          inArray(
            financeTransactions.id,
            rows.map((row) => row.id),
          ),
        ),
      );
    return { updated: rows.length };
  });
}

// ---------------------------------------------------------------------------
// Accounts (spec 7 FT-ACCT-01)
// ---------------------------------------------------------------------------

const ACCOUNT_GONE = "That account no longer exists.";

function duplicateNameError(name: string) {
  return financeFieldError("conflict", "name", `You already have an account named ${name}`);
}

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string; cause?: { code?: string } } | null) ?? null;
  return code?.code === "23505" || code?.cause?.code === "23505";
}

// Names are unique per user, case-insensitively and ignoring emoji, so "bank"
// and "🏦 Bank" clash. `exceptId` is the account being edited.
async function assertNameFree(executor: LedgerExecutor, userId: string, name: string, exceptId?: string) {
  const cipher = await userCipher(userId);
  const normalized = normalizeFinanceName(name);
  // The blind index is the uniqueness key once names are encrypted; the
  // plaintext normalised name still catches rows not yet backfilled.
  const rows = await executor
    .select({ id: financeAccounts.id, name: financeAccounts.name, nameEnc: financeAccounts.nameEnc })
    .from(financeAccounts)
    .where(
      and(
        eq(financeAccounts.userId, userId),
        or(
          eq(financeAccounts.nameBlind, cipher.blind(ACCOUNT, "nameBlind", normalized) ?? ""),
          eq(financeAccounts.nameNormalized, normalized),
        ),
      ),
    );
  const clash = rows.find((row) => row.id !== exceptId);
  if (clash) throw duplicateNameError(openAccountName(cipher, clash));
}

// The opening date can't be after the account's first transaction (either
// side). A new account has none yet.
async function assertOpeningDate(
  executor: LedgerExecutor,
  userId: string,
  accountId: string | null,
  openingDate: string | null,
) {
  if (!accountId || !openingDate) return;
  const [account] = await getLedgerAccounts(executor, userId, [accountId]);
  assertOpeningDateBeforeFirstTxn(openingDate, account?.firstActivityOn ?? null);
}

// Creates an account at the end of the user's order. The first account becomes
// the default account when settings exist and none is set.
export async function createAccountCore(userId: string, values: AccountValues): Promise<{ id: string }> {
  const cipher = await userCipher(userId);
  try {
    return await db.transaction(async (tx) => {
      await lockUserLedger(tx, userId);
      assertAmountInRange("opening", values.openingBalanceMinor, "openingBalanceMinor");
      await assertNameFree(tx, userId, values.name);
      const [{ next }] = await tx
        .select({ next: sql<number>`coalesce(max(${financeAccounts.sortOrder}), -1) + 1` })
        .from(financeAccounts)
        .where(eq(financeAccounts.userId, userId));
      const [created] = await tx
        .insert(financeAccounts)
        .values({
          userId,
          name: values.name,
          nameEnc: cipher.text(ACCOUNT, "name", values.name),
          nameBlind: cipher.blind(ACCOUNT, "nameBlind", normalizeFinanceName(values.name)),
          nameNormalized: normalizeFinanceName(values.name),
          type: values.type,
          icon: values.icon,
          color: values.color,
          openingBalanceMinor: values.openingBalanceMinor,
          openingBalanceMinorEnc: cipher.number("FinanceAccount", "openingBalanceMinor", values.openingBalanceMinor),
          openingDate: values.openingDate,
          sortOrder: Number(next),
        })
        .returning({ id: financeAccounts.id });
      await tx
        .update(financeSettings)
        .set({ defaultAccountId: created.id })
        .where(and(eq(financeSettings.userId, userId), sql`${financeSettings.defaultAccountId} is null`));
      return { id: created.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError(values.name);
    throw error;
  }
}

// Edits an account's name, type, icon, colour and opening balance.
export async function updateAccountCore(userId: string, values: UpdateAccountValues): Promise<{ id: string }> {
  const cipher = await userCipher(userId);
  try {
    return await db.transaction(async (tx) => {
      await lockUserLedger(tx, userId);
      const [existing] = await tx
        .select({ id: financeAccounts.id })
        .from(financeAccounts)
        .where(and(eq(financeAccounts.id, values.id), eq(financeAccounts.userId, userId)));
      if (!existing) throw new FinanceValidationError("not_found", ACCOUNT_GONE);
      assertAmountInRange("opening", values.openingBalanceMinor, "openingBalanceMinor");
      await assertNameFree(tx, userId, values.name, values.id);
      await assertOpeningDate(tx, userId, values.id, values.openingDate);
      await tx
        .update(financeAccounts)
        .set({
          name: values.name,
          nameEnc: cipher.text(ACCOUNT, "name", values.name),
          nameBlind: cipher.blind(ACCOUNT, "nameBlind", normalizeFinanceName(values.name)),
          nameNormalized: normalizeFinanceName(values.name),
          type: values.type,
          icon: values.icon,
          color: values.color,
          openingBalanceMinor: values.openingBalanceMinor,
          openingBalanceMinorEnc: cipher.number("FinanceAccount", "openingBalanceMinor", values.openingBalanceMinor),
          openingDate: values.openingDate,
        })
        .where(and(eq(financeAccounts.id, values.id), eq(financeAccounts.userId, userId)));
      return { id: values.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError(values.name);
    throw error;
  }
}

// Saves a drag-and-drop order: the listed accounts take positions 0…n-1.
export async function reorderAccountsCore(userId: string, orderedIds: readonly string[]): Promise<void> {
  await db.transaction(async (tx) => {
    const owned = await tx
      .select({ id: financeAccounts.id })
      .from(financeAccounts)
      .where(and(eq(financeAccounts.userId, userId), inArray(financeAccounts.id, [...orderedIds])));
    if (owned.length !== orderedIds.length) throw new FinanceValidationError("not_found", ACCOUNT_GONE);
    for (const [index, id] of orderedIds.entries()) {
      await tx
        .update(financeAccounts)
        .set({ sortOrder: index })
        .where(and(eq(financeAccounts.id, id), eq(financeAccounts.userId, userId)));
    }
  });
}

// ---------------------------------------------------------------------------
// Archive, delete and move (spec 7 FT-ACCT-05)
// ---------------------------------------------------------------------------

async function loadOwnAccount(executor: LedgerExecutor, userId: string, accountId: string) {
  const [account] = await executor
    .select({
      id: financeAccounts.id,
      name: financeAccounts.name,
      nameEnc: financeAccounts.nameEnc,
      archivedAt: financeAccounts.archivedAt,
    })
    .from(financeAccounts)
    .where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)));
  if (!account) throw new FinanceValidationError("not_found", ACCOUNT_GONE);
  return { ...account, name: openAccountName(await userCipher(userId), account) };
}

// Hides an account from pickers and the Overview. It keeps counting in
// history and totals, so no month's numbers change. If it was the default
// account, there is no default afterwards.
export async function archiveAccountCore(userId: string, accountId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const account = await loadOwnAccount(tx, userId, accountId);
    if (account.archivedAt) return;
    await tx.update(financeAccounts).set({ archivedAt: new Date() }).where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)));
    await tx
      .update(financeSettings)
      .set({ defaultAccountId: null })
      .where(and(eq(financeSettings.userId, userId), eq(financeSettings.defaultAccountId, accountId)));
  });
}

export async function unarchiveAccountCore(userId: string, accountId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await loadOwnAccount(tx, userId, accountId);
    await tx
      .update(financeAccounts)
      .set({ archivedAt: null })
      .where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)));
  });
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

// Deletes an account nothing refers to. One with transactions or recurring
// rules is refused with a message that says what to do instead.
export async function deleteAccountCore(userId: string, accountId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await loadOwnAccount(tx, userId, accountId);
    const [{ transactions }] = await tx
      .select({ transactions: sql<number>`count(*)` })
      .from(financeTransactions)
      .where(
        and(
          eq(financeTransactions.userId, userId),
          or(eq(financeTransactions.accountId, accountId), eq(financeTransactions.toAccountId, accountId)),
        ),
      );
    const used = Number(transactions);
    if (used > 0) {
      throw new FinanceValidationError(
        "in_use",
        `This account has ${plural(used, "transaction")}. Archive it instead, or move them to another account.`,
      );
    }
    const [{ rules }] = await tx
      .select({ rules: sql<number>`count(*)` })
      .from(financeRecurringRules)
      .where(
        and(
          eq(financeRecurringRules.userId, userId),
          or(eq(financeRecurringRules.accountId, accountId), eq(financeRecurringRules.toAccountId, accountId)),
        ),
      );
    if (Number(rules) > 0) {
      throw new FinanceValidationError(
        "in_use",
        `This account is used by ${plural(Number(rules), "recurring item")}. Archive it instead, or change those items first.`,
      );
    }
    await tx.delete(financeAccounts).where(and(eq(financeAccounts.id, accountId), eq(financeAccounts.userId, userId)));
  });
}

export type MoveResult = { moved: number };

// Reassigns every transaction of `fromId` (both sides of transfers) to
// `toId` in one DB transaction. A transfer between the two accounts would
// become a transfer from an account to itself, so the move is refused as a
// whole and the offending rows are listed.
export async function moveAccountTransactionsCore(
  userId: string,
  fromId: string,
  toId: string,
): Promise<MoveResult> {
  if (fromId === toId) throw financeFieldError("invalid", "toAccountId", "Choose a different account.");
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const from = await loadOwnAccount(tx, userId, fromId);
    const to = await loadOwnAccount(tx, userId, toId);
    if (to.archivedAt) {
      throw financeFieldError("archived", "toAccountId", "That account is archived. Choose another or restore it first.");
    }
    const clashing = await tx
      .select({
        occurredOn: financeTransactions.occurredOn,
        amountMinor: financeTransactions.amountMinor,
        amountMinorEnc: financeTransactions.amountMinorEnc,
        description: financeTransactions.description,
        descriptionEnc: financeTransactions.descriptionEnc,
      })
      .from(financeTransactions)
      .where(
        and(
          eq(financeTransactions.userId, userId),
          eq(financeTransactions.kind, "transfer"),
          or(
            and(eq(financeTransactions.accountId, fromId), eq(financeTransactions.toAccountId, toId)),
            and(eq(financeTransactions.accountId, toId), eq(financeTransactions.toAccountId, fromId)),
          ),
        ),
      )
      .orderBy(financeTransactions.occurredOn);
    if (clashing.length > 0) {
      const cipher = await userCipher(userId);
      const shown = clashing
        .slice(0, 5)
        .map((row) => openTxn(cipher, TXN, row))
        .map((row) => `${row.occurredOn} ${formatMoney(row.amountMinor)}${row.description ? ` (${row.description})` : ""}`)
        .join(", ");
      const more = clashing.length > 5 ? ` and ${clashing.length - 5} more` : "";
      throw financeFieldError(
        "invalid",
        "toAccountId",
        `${plural(clashing.length, "transfer")} between ${from.name} and ${to.name} would become a transfer from an account to itself: ${shown}${more}. Delete or edit them first.`,
      );
    }
    const asSource = await tx
      .update(financeTransactions)
      .set({ accountId: toId })
      .where(and(eq(financeTransactions.userId, userId), eq(financeTransactions.accountId, fromId)))
      .returning({ id: financeTransactions.id });
    const asTarget = await tx
      .update(financeTransactions)
      .set({ toAccountId: toId })
      .where(and(eq(financeTransactions.userId, userId), eq(financeTransactions.toAccountId, fromId)))
      .returning({ id: financeTransactions.id });
    return { moved: new Set([...asSource, ...asTarget].map((row) => row.id)).size };
  });
}

// ---------------------------------------------------------------------------
// Budgets (spec 8 FT-BUDGET-01)
// ---------------------------------------------------------------------------

const BUDGET_CATEGORY_GONE = "That category no longer exists.";

// A budget row is keyed by (user, category, month); month is NULL for the
// default. The unique index is on coalesce(month, '0001-01-01'), which
// onConflict can't target, so writes look the row up first, under the ledger
// lock, and the index remains the backstop against a race.
function budgetMonthColumn(target: BudgetTarget): string | null {
  return target.scope === "month" && target.month ? `${target.month}-01` : null;
}

function budgetRowFilter(userId: string, target: BudgetTarget) {
  const month = budgetMonthColumn(target);
  return and(
    eq(financeBudgets.userId, userId),
    eq(financeBudgets.categoryId, target.categoryId),
    month === null ? sql`${financeBudgets.month} is null` : eq(financeBudgets.month, month),
  );
}

// Budgets sit on the user's own top-level, active expense categories.
async function assertBudgetCategory(executor: LedgerExecutor, userId: string, categoryId: string) {
  const [category] = await executor
    .select({
      kind: financeCategories.kind,
      parentId: financeCategories.parentId,
      archivedAt: financeCategories.archivedAt,
    })
    .from(financeCategories)
    .where(and(eq(financeCategories.id, categoryId), eq(financeCategories.userId, userId)));
  if (!category) throw financeFieldError("not_found", "categoryId", BUDGET_CATEGORY_GONE);
  if (category.kind !== "expense" || category.parentId !== null) {
    throw financeFieldError("invalid", "categoryId", "Budgets are set on top-level expense categories.");
  }
  if (category.archivedAt) {
    throw financeFieldError("archived", "categoryId", "That category is archived. Restore it to set a budget.");
  }
}

async function upsertBudget(executor: LedgerExecutor, userId: string, values: BudgetValues) {
  assertAmountInRange("budget", values.amountMinor);
  const cipher = await userCipher(userId);
  const amountMinorEnc = cipher.number("FinanceBudget", "amountMinor", values.amountMinor);
  const [existing] = await executor
    .select({ id: financeBudgets.id })
    .from(financeBudgets)
    .where(budgetRowFilter(userId, values));
  if (existing) {
    await executor
      .update(financeBudgets)
      .set({ amountMinor: values.amountMinor, amountMinorEnc })
      .where(and(eq(financeBudgets.id, existing.id), eq(financeBudgets.userId, userId)));
    return;
  }
  await executor.insert(financeBudgets).values({
    userId,
    categoryId: values.categoryId,
    month: budgetMonthColumn(values),
    amountMinor: values.amountMinor,
    amountMinorEnc,
  });
}

// Sets a category's default budget, or its override for one month.
export async function setBudgetCore(userId: string, values: BudgetValues): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await assertBudgetCategory(tx, userId, values.categoryId);
    await upsertBudget(tx, userId, values);
  });
}

// Removes the default, or the month override (the default shows again). Clearing
// a budget that isn't there is not an error. Works for archived categories too.
export async function clearBudgetCore(userId: string, target: BudgetTarget): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await tx.delete(financeBudgets).where(budgetRowFilter(userId, target));
  });
}

// Many amounts at once ("Edit all"): every row or none, in one transaction.
export async function setBudgetsBulkCore(userId: string, values: BulkBudgetValues): Promise<{ saved: number }> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    for (const item of values.items) {
      await assertBudgetCategory(tx, userId, item.categoryId);
      await upsertBudget(tx, userId, { categoryId: item.categoryId, scope: values.scope, month: values.month, amountMinor: item.amountMinor });
    }
    return { saved: values.items.length };
  });
}

// What copying last month into `month` would change, for the preview.
async function planCopyFor(executor: LedgerExecutor, userId: string, month: MonthKey): Promise<CopyPlan> {
  const [categories, previousRows, currentRows] = await Promise.all([
    getExpenseCategories(executor, userId),
    getBudgetRows(executor, userId, previousMonthOf(month)),
    getBudgetRows(executor, userId, month),
  ]);
  const previous = resolveBudgets({ month: previousMonthOf(month), budgets: previousRows, categories, spendByCategory: {} });
  const current = resolveBudgets({ month, budgets: currentRows, categories, spendByCategory: {} });
  const overrides = new Map(
    currentRows.filter((row) => row.month === `${month}-01`).map((row) => [row.categoryId, row.amountMinor] as const),
  );
  return planCopy(previous.budgets, current.budgets, overrides);
}

export async function previewCopyBudgetsCore(userId: string, month: MonthKey): Promise<CopyPlan> {
  return planCopyFor(db, userId, month);
}

// Writes last month's effective budgets as `month` overrides. Overrides that
// would change are only replaced with `overwrite`; otherwise nothing is written.
export async function copyBudgetsFromPreviousMonthCore(
  userId: string,
  values: { month: MonthKey; overwrite?: boolean },
): Promise<{ created: number; overwritten: number }> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const plan = await planCopyFor(tx, userId, values.month);
    if (plan.toOverwrite.length > 0 && !values.overwrite) {
      throw new FinanceValidationError(
        "invalid",
        `${plan.toOverwrite.length === 1 ? "1 category already has" : `${plan.toOverwrite.length} categories already have`} its own amount for this month. Confirm to overwrite.`,
      );
    }
    for (const item of [...plan.toCreate, ...plan.toOverwrite]) {
      await upsertBudget(tx, userId, { categoryId: item.categoryId, scope: "month", month: values.month, amountMinor: item.amountMinor });
    }
    return { created: plan.toCreate.length, overwritten: plan.toOverwrite.length };
  });
}

// "Make these the defaults": each of the month's overrides becomes the default
// and the override goes, so every month now uses it.
export async function promoteOverridesToDefaultsCore(userId: string, month: MonthKey): Promise<{ promoted: number }> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const rows = await tx
      .select({
        id: financeBudgets.id,
        categoryId: financeBudgets.categoryId,
        amountMinor: financeBudgets.amountMinor,
        amountMinorEnc: financeBudgets.amountMinorEnc,
      })
      .from(financeBudgets)
      .where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.month, `${month}-01`)));
    const cipher = await userCipher(userId);
    for (const row of rows) {
      const amountMinor = Number(openAmount(cipher, "FinanceBudget", row).amountMinor);
      await upsertBudget(tx, userId, { categoryId: row.categoryId, scope: "default", month: null, amountMinor });
      await tx.delete(financeBudgets).where(and(eq(financeBudgets.id, row.id), eq(financeBudgets.userId, userId)));
    }
    return { promoted: rows.length };
  });
}

// ---------------------------------------------------------------------------
// First-run setup (spec 11 FT-SET-01)
// ---------------------------------------------------------------------------

export type SetupResult = { mode: "fresh" | "import"; alreadyDone: boolean };

// Settings, accounts and seeded categories in one DB transaction under the
// ledger lock. Idempotent: once setupCompletedAt is set, a second (or
// concurrent) submit changes nothing. An account whose name already exists is
// left alone rather than duplicated or overwritten, so someone who already
// has data (before the setup gate existed) isn't doubled up.
export async function completeFinanceSetupCore(userId: string, values: CompleteSetupValues): Promise<SetupResult> {
  const accounts =
    values.mode === "import"
      ? [{ name: "Bank", type: "bank" as const, openingBalanceMinor: 0, openingDate: null as string | null }]
      : values.accounts;
  const defaultIndex = values.mode === "import" ? 0 : (values.defaultIndex ?? 0);

  const cipher = await userCipher(userId);
  try {
    return await db.transaction(async (tx) => {
      await lockUserLedger(tx, userId);
      await tx.insert(financeSettings).values({ userId }).onConflictDoNothing();
      const [settings] = await tx
        .select({ setupCompletedAt: financeSettings.setupCompletedAt })
        .from(financeSettings)
        .where(eq(financeSettings.userId, userId));
      if (settings?.setupCompletedAt) return { mode: values.mode, alreadyDone: true };

      const existing = await tx
        .select({
          id: financeAccounts.id,
          nameNormalized: financeAccounts.nameNormalized,
          nameBlind: financeAccounts.nameBlind,
        })
        .from(financeAccounts)
        .where(eq(financeAccounts.userId, userId));
      // Keyed by the name's blind index; rows not yet backfilled are indexed here.
      const blindOf = (normalized: string) => cipher.blind(ACCOUNT, "nameBlind", normalized) ?? normalized;
      const idByName = new Map(existing.map((row) => [row.nameBlind ?? blindOf(row.nameNormalized), row.id]));
      const [{ next }] = await tx
        .select({ next: sql<number>`coalesce(max(${financeAccounts.sortOrder}), -1) + 1` })
        .from(financeAccounts)
        .where(eq(financeAccounts.userId, userId));

      let order = Number(next);
      let defaultAccountId: string | null = null;
      for (const [index, account] of accounts.entries()) {
        const key = normalizeFinanceName(account.name);
        let accountId = idByName.get(blindOf(key));
        if (accountId === undefined) {
          const [created] = await tx
            .insert(financeAccounts)
            .values({
              userId,
              name: account.name,
              nameEnc: cipher.text(ACCOUNT, "name", account.name),
              nameBlind: blindOf(key),
              nameNormalized: key,
              type: account.type,
              openingBalanceMinor: account.openingBalanceMinor,
              openingBalanceMinorEnc: cipher.number("FinanceAccount", "openingBalanceMinor", account.openingBalanceMinor),
              openingDate: account.openingDate,
              sortOrder: order++,
            })
            .returning({ id: financeAccounts.id });
          accountId = created.id;
          idByName.set(blindOf(key), accountId);
        }
        if (index === defaultIndex) defaultAccountId = accountId;
      }

      const only = values.mode === "import" || !values.categoryKeys ? undefined : new Set(values.categoryKeys);
      await seedDefaultCategories(tx, userId, only);

      await tx
        .update(financeSettings)
        .set({ defaultAccountId, setupCompletedAt: new Date() })
        .where(eq(financeSettings.userId, userId));
      return { mode: values.mode, alreadyDone: false };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new FinanceValidationError("invalid", "Those accounts clash with existing ones. Rename them and try again.");
    throw error;
  }
}

// ---------------------------------------------------------------------------
// Settings (spec 11 FT-SET-02)
// ---------------------------------------------------------------------------

// Sets the account the add dialog preselects: one of the user's own, not
// archived.
export async function updateFinanceSettingsCore(userId: string, values: UpdateSettingsValues): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const account = await loadOwnAccount(tx, userId, values.defaultAccountId);
    if (account.archivedAt) {
      throw financeFieldError("archived", "defaultAccountId", "An archived account can't be the default. Restore it first.");
    }
    await tx.insert(financeSettings).values({ userId }).onConflictDoNothing();
    await tx
      .update(financeSettings)
      .set({ defaultAccountId: account.id })
      .where(eq(financeSettings.userId, userId));
  });
}

export type DeleteAllResult = { transactions: number; accounts: number; categories: number };

// Removes every finance row of the user, settings last, in one DB transaction,
// so setup starts over. Only finance tables are touched: tasks, health and the
// account itself stay. The child tables go first because transactions, rules
// and occurrences reference accounts and categories with ON DELETE RESTRICT.
export async function deleteAllFinanceDataCore(userId: string): Promise<DeleteAllResult> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const removed = await tx
      .delete(financeTransactions)
      .where(eq(financeTransactions.userId, userId))
      .returning({ id: financeTransactions.id });
    await tx.delete(financeRecurringOccurrences).where(eq(financeRecurringOccurrences.userId, userId));
    await tx.delete(financeRecurringRules).where(eq(financeRecurringRules.userId, userId));
    await tx.delete(financeBudgets).where(eq(financeBudgets.userId, userId));
    await tx.delete(financeCategoryMappings).where(eq(financeCategoryMappings.userId, userId));
    await tx.delete(financeImportBatches).where(eq(financeImportBatches.userId, userId));
    const categories = await tx
      .delete(financeCategories)
      .where(eq(financeCategories.userId, userId))
      .returning({ id: financeCategories.id });
    const accounts = await tx
      .delete(financeAccounts)
      .where(eq(financeAccounts.userId, userId))
      .returning({ id: financeAccounts.id });
    await tx.delete(financeSettings).where(eq(financeSettings.userId, userId));
    return { transactions: removed.length, accounts: accounts.length, categories: categories.length };
  });
}
