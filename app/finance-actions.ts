"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";

import {
  mapDatabaseError,
  toFinanceActionFailure,
  unknownFinanceFailure,
  type FinanceActionFailure,
  type FinanceActionResult,
  type FinanceFieldErrors,
} from "@/lib/finance/errors";
import {
  archiveCategoryCore,
  mergeCategoriesCore,
  previewMergeCategoriesCore,
  reorderCategoriesCore,
  unarchiveCategoryCore,
  type MergePreview,
  createCategoryCore,
  createCategoryInlineCore,
  deleteCategoryCore,
  updateCategoryCore,
} from "@/lib/finance/category-mutations";
import {
  archiveAccountCore,
  bulkUpdateTransactionsCore,
  clearBudgetCore,
  completeFinanceSetupCore,
  copyBudgetsFromPreviousMonthCore,
  createAccountCore,
  createRuleCore,
  deleteAllFinanceDataCore,
  updateFinanceSettingsCore,
  deleteRuleCore,
  pauseRuleCore,
  resumeRuleCore,
  updateRuleCore,
  deleteAccountCore,
  moveAccountTransactionsCore,
  unarchiveAccountCore,
  type MoveResult,
  type DeleteAllResult,
  type SetupResult,
  createTransactionCore,
  deleteTransactionsCore,
  postOccurrenceCore,
  previewCopyBudgetsCore,
  previewReconcileCore,
  promoteOverridesToDefaultsCore,
  reconcileAccountCore,
  reorderAccountsCore,
  restoreTransactionsCore,
  setBudgetCore,
  setBudgetsBulkCore,
  skipOccurrenceCore,
  updateAccountCore,
  updateTransactionCore,
  type PostOccurrenceResult,
  type ReconcilePreview,
  type ReconcileResult,
  type RestoreResult,
  type UpdateTransactionResult,
} from "@/lib/finance/mutations";
import {
  accountIdSchema,
  accountSchema,
  moveAccountTransactionsSchema,
  bulkBudgetsSchema,
  bulkUpdateTransactionsSchema,
  categoryIdSchema,
  categorySchema,
  mergeCategoriesSchema,
  previewMergeSchema,
  reorderCategoriesSchema,
  inlineCategorySchema,
  updateCategorySchema,
  clearBudgetSchema,
  completeSetupSchema,
  copyBudgetsSchema,
  deleteAllDataSchema,
  deleteTransactionsSchema,
  updateSettingsSchema,
  occurrenceSchema,
  postOccurrenceSchema,
  promoteBudgetsSchema,
  recurringRuleSchema,
  ruleTargetSchema,
  toRuleInput,
  updateRecurringRuleSchema,
  reconcilePreviewSchema,
  reconcileSchema,
  reorderAccountsSchema,
  setBudgetSchema,
  toFinanceFieldErrors,
  toTransactionInput,
  transactionSchema,
  undoDeleteSchema,
  updateAccountSchema,
  updateTransactionSchema,
} from "@/lib/finance/schemas";
import { getFinanceUserId } from "@/lib/finance/session";
import { importDecisionsSchema } from "@/lib/finance/import/decisions-schema";
import { ImportError } from "@/lib/finance/import/errors";
import type { ImportPreview, ImportResult } from "@/lib/finance/import/preview-types";
import { undoImportCore, type UndoResult } from "@/lib/finance/import/history";
import { commitImport, previewImport } from "@/lib/finance/import/service";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { getCarryForwardExplanation as loadCarryForwardExplanation, getTransactionsPage } from "@/lib/finance/data";
import type { CarryForwardExplanation } from "@/lib/finance/carry-forward";
import { budgetWarningFor, type BudgetWarning, type CopyPlan } from "@/lib/finance/budgets";
import { getBudgetsForUser } from "@/lib/finance/budget-queries";
import { db } from "@/lib/db";
import { currentMonth, isMonthKey, type MonthKey } from "@/lib/finance/month";
import { decodeCursor, paramsFromSearch, parseTransactionFilters } from "@/lib/finance/transaction-filters";
import type { TransactionPage } from "@/lib/finance/transaction-queries";
import { createFinanceUndoToken, verifyFinanceUndoToken } from "@/lib/finance/undo-token";
import { getFinanceToday } from "@/lib/finance/today";
import { latestTimeToday } from "@/lib/finance/transaction-time";
import { getHealthTimeZone } from "@/lib/health/today";
import { undoSecret } from "@/lib/health/undo-token";

// Server actions for the finance module. Thin wrappers over
// lib/finance/mutations.ts: parse with the shared Zod schemas, take the user
// from the session (never from the input), run the core, revalidate every
// finance page. A FinanceValidationError becomes { ok: false, … } with our
// own message; anything else is logged and returned as code "unknown".

function invalid(fieldErrors: FinanceFieldErrors, message = "Check the highlighted fields."): FinanceActionFailure {
  return { ok: false, code: "invalid", fieldErrors, message };
}

function fromMutationError(error: unknown): FinanceActionFailure {
  unstable_rethrow(error);
  // A file the importer can't read: the message is written for the uploader.
  if (error instanceof ImportError) {
    return { ok: false, code: "import_file", fieldErrors: { file: error.message }, message: error.message };
  }
  const failure = toFinanceActionFailure(error) ?? toFinanceActionFailure(mapDatabaseError(error));
  if (failure) return failure;
  console.error("[finance] server action failed", error);
  return unknownFinanceFailure();
}

function revalidateFinance() {
  revalidatePath("/finance", "layout");
}

// ---------------------------------------------------------------------------
// Reconcile (spec 3 FT-LEDGER-04)
// ---------------------------------------------------------------------------

export async function previewReconcile(input: {
  accountId: string;
  onDate: string;
}): Promise<FinanceActionResult<ReconcilePreview>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = reconcilePreviewSchema(today).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    return { ok: true, data: await previewReconcileCore(userId, parsed.data) };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function reconcileAccount(input: {
  accountId: string;
  onDate: string;
  actualBalanceMinor: number;
  note?: string;
}): Promise<FinanceActionResult<ReconcileResult>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = reconcileSchema(today).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await reconcileAccountCore(userId, parsed.data, today);
    if (result.transactionId) revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Recurring due items (spec 9 FT-RECUR-02), posted from the Overview
// ---------------------------------------------------------------------------

export async function postOccurrence(input: {
  ruleId: string;
  month: string;
  amountMinor?: number;
}): Promise<FinanceActionResult<PostOccurrenceResult>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = postOccurrenceSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await postOccurrenceCore(userId, parsed.data, today);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function skipOccurrence(input: { ruleId: string; month: string }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = occurrenceSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await skipOccurrenceCore(userId, parsed.data, today);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Recurring rules (spec 9 FT-RECUR-01)
// ---------------------------------------------------------------------------

// Raw form values: the amount is the text the person typed, the months are
// "YYYY-MM" and the day is a number or its text.
export type RuleFormInput = {
  kind: string;
  amount: string;
  accountId?: string;
  toAccountId?: string;
  categoryId?: string;
  subcategoryId?: string;
  description?: string;
  dayOfMonth: number | string;
  startMonth: string;
  endMonth?: string | null;
  mode: string;
};

export async function createRule(input: RuleFormInput): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = recurringRuleSchema(today).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await createRuleCore(userId, toRuleInput(parsed.data));
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function updateRule(input: RuleFormInput & { id: string }): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = updateRecurringRuleSchema(today).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await updateRuleCore(userId, toRuleInput(parsed.data));
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

async function ruleAction(
  input: { id: string },
  run: (userId: string, values: { id: string }, today: string) => Promise<void>,
): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = ruleTargetSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await run(userId, parsed.data, today);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function pauseRule(input: { id: string }): Promise<FinanceActionResult> {
  return ruleAction(input, (userId, values) => pauseRuleCore(userId, values));
}

export async function resumeRule(input: { id: string }): Promise<FinanceActionResult> {
  return ruleAction(input, resumeRuleCore);
}

export async function deleteRule(input: { id: string }): Promise<FinanceActionResult> {
  return ruleAction(input, (userId, values) => deleteRuleCore(userId, values));
}

// ---------------------------------------------------------------------------
// Transactions (spec 5 FT-TXN-01)
// ---------------------------------------------------------------------------

// Raw form values: the amount is the text the person typed.
export type TransactionFormInput = {
  kind: string;
  amount: string;
  occurredOn: string;
  // "HH:mm" or "" for none. An edit that leaves it out keeps the stored time.
  occurredTime?: string;
  accountId?: string;
  toAccountId?: string;
  categoryId?: string;
  subcategoryId?: string;
  description?: string;
};

export type AddTransactionResult = {
  id: string;
  // Set when an expense in the current month moved its category's budget past
  // 80% or 100% (spec 8 FT-BUDGET-03); never for past months.
  budget?: BudgetWarning;
};

export async function addTransaction(input: TransactionFormInput): Promise<FinanceActionResult<AddTransactionResult>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = transactionSchema(today, latestTimeToday(today, await getHealthTimeZone())).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const transaction = toTransactionInput(parsed.data);
    // Only a current-month expense can cross a budget; read the standing
    // before the insert so the warning is about this save, not an earlier one.
    const month = currentMonth(today);
    const watched =
      transaction.kind === "expense" && transaction.occurredOn.startsWith(month)
        ? await budgetStanding(userId, month, transaction.categoryId)
        : null;
    const result = await createTransactionCore(userId, transaction);
    revalidateFinance();
    const budget =
      watched && transaction.kind === "expense"
        ? (budgetWarningFor(watched.name, watched.budgetMinor, watched.spentMinor, transaction.amountMinor) ?? undefined)
        : undefined;
    return { ok: true, data: budget ? { ...result, budget } : result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function updateTransaction(
  input: TransactionFormInput & { id: string },
): Promise<FinanceActionResult<UpdateTransactionResult>> {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const parsed = updateTransactionSchema(today, latestTimeToday(today, await getHealthTimeZone())).safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await updateTransactionCore(userId, toTransactionInput(parsed.data));
    if (result.changed) revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// The category's budget and spend this month, or null when it has no budget.
// A failed read never blocks the save: the warning is skipped.
async function budgetStanding(userId: string, month: MonthKey, categoryId: string) {
  try {
    const { budgets } = await getBudgetsForUser(db, userId, month);
    const found = budgets.find((budget) => budget.categoryId === categoryId);
    return found ? { name: found.name, budgetMinor: found.budgetMinor, spentMinor: found.spentMinor } : null;
  } catch (error) {
    console.error("[finance] budget standing failed", error);
    return null;
  }
}

export type DeleteTransactionsResult = {
  count: number;
  totalMinor: number;
  // Seals the deleted rows for undoDeleteTransactions; valid for two minutes.
  undoToken: string;
};

export async function deleteTransactions(input: { ids: string[] }): Promise<FinanceActionResult<DeleteTransactionsResult>> {
  const userId = await getFinanceUserId();
  const parsed = deleteTransactionsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const rows = await deleteTransactionsCore(userId, parsed.data.ids);
    revalidateFinance();
    return {
      ok: true,
      data: {
        count: rows.length,
        totalMinor: rows.reduce((sum, row) => sum + Math.abs(row.amountMinor), 0),
        undoToken: createFinanceUndoToken({ userId, rows }, undoSecret()),
      },
    };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function undoDeleteTransactions(input: { token: string }): Promise<FinanceActionResult<RestoreResult>> {
  const userId = await getFinanceUserId();
  const parsed = undoDeleteSchema.safeParse(input);
  const payload = parsed.success ? verifyFinanceUndoToken(parsed.data.token, userId, undoSecret()) : null;
  if (!payload) {
    return { ok: false, code: "undo_expired", fieldErrors: {}, message: "Undo is no longer available." };
  }
  try {
    const result = await restoreTransactionsCore(userId, payload.rows);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function bulkUpdateTransactions(input: {
  ids: string[];
  categoryId?: string;
  subcategoryId?: string;
  accountId?: string;
}): Promise<FinanceActionResult<{ updated: number }>> {
  const userId = await getFinanceUserId();
  const parsed = bulkUpdateTransactionsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await bulkUpdateTransactionsCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// The next page of the Transactions list ("Load more"). `search` is the
// page's query string, so the filters are parsed by the same code as the page.
export async function loadMoreTransactions(input: {
  search: string;
  cursor: string;
}): Promise<FinanceActionResult<TransactionPage>> {
  await getFinanceUserId();
  const cursor = decodeCursor(input.cursor);
  if (!cursor) return { ok: false, code: "invalid", fieldErrors: {}, message: "Couldn't load more. Refresh the page." };
  try {
    const today = await getFinanceToday();
    const filters = parseTransactionFilters(paramsFromSearch(String(input.search ?? "")), today);
    return { ok: true, data: await getTransactionsPage(filters, cursor) };
  } catch (error) {
    return fromMutationError(error);
  }
}

// The carried-forward drill-down popover (spec 6 FT-MONTH-03), loaded when it
// opens. The user comes from the session; `month` is validated.
export async function getCarryForwardExplanation(input: {
  month: string;
}): Promise<FinanceActionResult<CarryForwardExplanation | null>> {
  await getFinanceUserId();
  if (!isMonthKey(input.month)) return { ok: false, code: "invalid", fieldErrors: {}, message: "That month isn't valid." };
  try {
    const today = await getFinanceToday();
    return { ok: true, data: await loadCarryForwardExplanation(input.month, today) };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Accounts (spec 7 FT-ACCT-01)
// ---------------------------------------------------------------------------

// Raw form values: the opening balance is the text the person typed.
export type AccountFormInput = {
  name: string;
  type: string;
  icon?: string | null;
  color?: string | null;
  openingBalance?: string;
  openingDate?: string | null;
};

export async function createAccount(input: AccountFormInput): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const parsed = accountSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await createAccountCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function updateAccount(input: AccountFormInput & { id: string }): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const parsed = updateAccountSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await updateAccountCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function reorderAccounts(input: { orderedIds: string[] }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = reorderAccountsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await reorderAccountsCore(userId, parsed.data.orderedIds);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

async function accountAction(
  input: { id: string },
  run: (userId: string, id: string) => Promise<void>,
): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = accountIdSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await run(userId, parsed.data.id);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

// Archived accounts leave pickers and the Overview but keep counting in history.
export async function archiveAccount(input: { id: string }): Promise<FinanceActionResult> {
  return accountAction(input, archiveAccountCore);
}

export async function unarchiveAccount(input: { id: string }): Promise<FinanceActionResult> {
  return accountAction(input, unarchiveAccountCore);
}

// Only an account nothing refers to can be deleted.
export async function deleteAccount(input: { id: string }): Promise<FinanceActionResult> {
  return accountAction(input, deleteAccountCore);
}

export async function moveAccountTransactions(input: {
  fromId: string;
  toId: string;
}): Promise<FinanceActionResult<MoveResult>> {
  const userId = await getFinanceUserId();
  const parsed = moveAccountTransactionsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await moveAccountTransactionsCore(userId, parsed.data.fromId, parsed.data.toId);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Budgets (spec 8 FT-BUDGET-01)
// ---------------------------------------------------------------------------

export async function setBudget(input: {
  categoryId: string;
  // The amount as typed ("8,000").
  amount: string;
  scope: string;
  month?: string | null;
}): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = setBudgetSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await setBudgetCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function clearBudget(input: {
  categoryId: string;
  scope: string;
  month?: string | null;
}): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = clearBudgetSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await clearBudgetCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function setBudgetsBulk(input: {
  scope: string;
  month?: string | null;
  items: { categoryId: string; amount: string }[];
}): Promise<FinanceActionResult<{ saved: number }>> {
  const userId = await getFinanceUserId();
  const parsed = bulkBudgetsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await setBudgetsBulkCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function previewCopyBudgets(input: { month: string }): Promise<FinanceActionResult<CopyPlan>> {
  const userId = await getFinanceUserId();
  const parsed = promoteBudgetsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    return { ok: true, data: await previewCopyBudgetsCore(userId, parsed.data.month) };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function copyBudgetsFromLastMonth(input: {
  month: string;
  overwrite?: boolean;
}): Promise<FinanceActionResult<{ created: number; overwritten: number }>> {
  const userId = await getFinanceUserId();
  const parsed = copyBudgetsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await copyBudgetsFromPreviousMonthCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function promoteBudgetsToDefaults(input: { month: string }): Promise<FinanceActionResult<{ promoted: number }>> {
  const userId = await getFinanceUserId();
  const parsed = promoteBudgetsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await promoteOverridesToDefaultsCore(userId, parsed.data.month);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// First-run setup (spec 11 FT-SET-01)
// ---------------------------------------------------------------------------

// Raw wizard values: balances are the text the person typed.
export type SetupFormInput = {
  mode: string;
  accounts?: { name: string; type: string; openingBalance?: string; openingDate: string }[];
  defaultIndex?: number;
  categoryKeys?: string[];
};

export async function completeFinanceSetup(input: SetupFormInput): Promise<FinanceActionResult<SetupResult>> {
  const userId = await getFinanceUserId();
  const parsed = completeSetupSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await completeFinanceSetupCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Settings (spec 11 FT-SET-02)
// ---------------------------------------------------------------------------

export async function updateFinanceSettings(input: { defaultAccountId: string }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = updateSettingsSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await updateFinanceSettingsCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

// "Delete all finance data". The caller types DELETE; the check is repeated
// here because the dialog's check is only a convenience.
export async function deleteAllFinanceData(input: { confirmation: string }): Promise<FinanceActionResult<DeleteAllResult>> {
  const userId = await getFinanceUserId();
  const parsed = deleteAllDataSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error), "Type DELETE to confirm.");
  try {
    const result = await deleteAllFinanceDataCore(userId);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Categories (spec 11 FT-SET-03)
// ---------------------------------------------------------------------------

export type CategoryFormInput = {
  kind: string;
  parentId?: string | null;
  name: string;
  icon?: string | null;
  color?: string | null;
};

export async function createCategory(input: CategoryFormInput): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const parsed = categorySchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await createCategoryCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function updateCategory(
  input: { id: string; name: string; icon?: string | null; color?: string | null },
): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const parsed = updateCategorySchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await updateCategoryCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function deleteCategory(input: { id: string }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = categoryIdSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await deleteCategoryCore(userId, parsed.data.id);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

// The add dialog's "+ New category": selects an existing sibling of that name
// instead of failing.
export async function createCategoryInline(input: {
  kind: string;
  parentId?: string | null;
  name: string;
}): Promise<FinanceActionResult<{ id: string }>> {
  const userId = await getFinanceUserId();
  const parsed = inlineCategorySchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await createCategoryInlineCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Merge, reorder and archive (spec 11 FT-SET-04)
// ---------------------------------------------------------------------------

export async function reorderCategories(input: { orderedIds: string[] }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = reorderCategoriesSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await reorderCategoriesCore(userId, parsed.data.orderedIds);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function archiveCategory(input: { id: string }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = categoryIdSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await archiveCategoryCore(userId, parsed.data.id);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function unarchiveCategory(input: { id: string }): Promise<FinanceActionResult> {
  const userId = await getFinanceUserId();
  const parsed = categoryIdSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    await unarchiveCategoryCore(userId, parsed.data.id);
    revalidateFinance();
    return { ok: true, data: undefined };
  } catch (error) {
    return fromMutationError(error);
  }
}

// The counts shown before a merge is confirmed. Changes nothing.
export async function previewMergeCategories(input: {
  fromId: string;
  intoId: string;
}): Promise<FinanceActionResult<MergePreview>> {
  const userId = await getFinanceUserId();
  const parsed = previewMergeSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    return { ok: true, data: await previewMergeCategoriesCore(userId, parsed.data.fromId, parsed.data.intoId) };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function mergeCategories(input: {
  fromId: string;
  intoId: string;
  confirmBudgets?: boolean;
}): Promise<FinanceActionResult<MergePreview>> {
  const userId = await getFinanceUserId();
  const parsed = mergeCategoriesSchema.safeParse(input);
  if (!parsed.success) return invalid(toFinanceFieldErrors(parsed.error));
  try {
    const result = await mergeCategoriesCore(userId, parsed.data);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

// ---------------------------------------------------------------------------
// Excel import (spec 12 FT-IMPORT-07)
// ---------------------------------------------------------------------------

// The wizard posts the file and its decisions as FormData. The server re-parses
// the file on every call and trusts nothing but the decisions.
async function readImportForm(formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    throw new ImportError("not_xlsx", "Choose an Excel workbook (.xlsx) to import.");
  }
  if (!/\.xlsx$/i.test(file.name)) {
    throw new ImportError("not_xlsx", "Upload an Excel workbook (.xlsx). CSV and older .xls files aren't supported.");
  }
  if (file.size > FINANCE_LIMITS.importMaxBytes) {
    throw new ImportError("too_large", `The file is larger than ${FINANCE_LIMITS.importMaxBytes / (1024 * 1024)} MB.`);
  }
  const raw = formData.get("decisions");
  let decisions = null;
  if (typeof raw === "string" && raw !== "") {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new ImportError("corrupt", "Those import choices couldn't be read. Please re-upload.");
    }
    const parsed = importDecisionsSchema.safeParse(json);
    if (!parsed.success) throw new ImportError("corrupt", "Those import choices couldn't be read. Please re-upload.");
    decisions = parsed.data;
  }
  const hash = formData.get("fileHash");
  return {
    fileName: file.name,
    buffer: await file.arrayBuffer(),
    decisions,
    fileHash: typeof hash === "string" ? hash : "",
  };
}

export async function previewFinanceImport(formData: FormData): Promise<FinanceActionResult<ImportPreview>> {
  const userId = await getFinanceUserId();
  try {
    const input = await readImportForm(formData);
    return { ok: true, data: await previewImport(userId, input) };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function commitFinanceImport(formData: FormData): Promise<FinanceActionResult<ImportResult>> {
  const userId = await getFinanceUserId();
  try {
    const input = await readImportForm(formData);
    if (!input.decisions) throw new ImportError("corrupt", "Those import choices couldn't be read. Please re-upload.");
    const result = await commitImport(userId, { ...input, decisions: input.decisions });
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}

export async function undoFinanceImport(input: { batchId: string }): Promise<FinanceActionResult<UndoResult>> {
  const userId = await getFinanceUserId();
  const batchId = typeof input?.batchId === "string" ? input.batchId : "";
  if (!/^[a-z0-9]{1,64}$/.test(batchId)) return invalid({}, "That import no longer exists.");
  try {
    const result = await undoImportCore(userId, batchId);
    revalidateFinance();
    return { ok: true, data: result };
  } catch (error) {
    return fromMutationError(error);
  }
}
