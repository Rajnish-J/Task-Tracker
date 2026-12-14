// Finance write path. Each *Core takes the user id from its caller (server
// actions read it from the session, never from the form) and scopes every
// statement to it. Failures are FinanceValidationErrors.

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeTransactions } from "@/lib/db/finance-schema";
import { FinanceValidationError, financeFieldError } from "@/lib/finance/errors";
import { getAccountBalancesForUser, type LedgerExecutor } from "@/lib/finance/ledger-queries";
import { formatMoney } from "@/lib/finance/money";
import { isPostableDifference, reconcileDifference } from "@/lib/finance/reconcile";
import type { ReconcilePreviewValues, ReconcileValues } from "@/lib/finance/schemas";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Serialises a user's balance-changing writes, so two reconciles can't both
// read the same computed balance and post twice.
async function lockUserLedger(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`finance-ledger:${userId}`}))`);
}

// The account, checked for reconciling on `onDate`: the user's own, not
// archived, and the date not before its opening date.
async function loadReconcilableAccount(executor: LedgerExecutor, userId: string, accountId: string, onDate: string) {
  const [account] = await executor
    .select({
      id: financeAccounts.id,
      name: financeAccounts.name,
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
  return account;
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
    const [inserted] = await tx
      .insert(financeTransactions)
      .values({
        userId,
        kind: "adjustment",
        accountId: values.accountId,
        amountMinor: differenceMinor,
        occurredOn: values.onDate,
        description: values.note ?? `Balance reconciled to ${formatMoney(values.actualBalanceMinor)}`,
      })
      .returning({ id: financeTransactions.id });
    return { ...result, transactionId: inserted.id };
  });
}
