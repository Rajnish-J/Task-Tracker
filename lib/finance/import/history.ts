// Import history and undo (spec 12 FT-IMPORT-08). Server only.

import { and, desc, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeImportBatches, financeTransactions } from "@/lib/db/finance-schema";
import type { ImportFormat, ImportStatus } from "@/lib/finance/constants";
import { FinanceValidationError } from "@/lib/finance/errors";
import { undoBlockedBy } from "@/lib/finance/import/undo-rules";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { lockUserLedger } from "@/lib/finance/mutations";
import { userCipher } from "@/lib/security/cipher";

export type ImportHistoryItem = {
  id: string;
  fileName: string;
  format: ImportFormat;
  createdAt: Date;
  status: ImportStatus;
  totalRows: number;
  insertedRows: number;
  adjustmentRows: number;
  checkpointRows: number;
  duplicateRows: number;
  errorRows: number;
  // What undo would delete now, and how many of those were edited since.
  liveTransactions: number;
  editedTransactions: number;
  // The later import that must be undone first, if any.
  blockedBy: { id: string; fileName: string } | null;
};

export async function getImportHistory(executor: LedgerExecutor, userId: string): Promise<ImportHistoryItem[]> {
  const cipher = await userCipher(userId);
  const batches = (
    await executor
      .select()
      .from(financeImportBatches)
      .where(eq(financeImportBatches.userId, userId))
      .orderBy(desc(financeImportBatches.createdAt))
  ).map((b) => ({ ...b, fileName: cipher.openText("FinanceImportBatch", "fileName", b.fileNameEnc, b.fileName) ?? b.fileName }));
  if (batches.length === 0) return [];

  // An edit clears the fingerprint (FT-TXN-05); an adjustment never has one.
  const t = financeTransactions;
  const live = await executor
    .select({
      batchId: t.importBatchId,
      total: sql<number>`count(*)::int`,
      edited: sql<number>`count(*) filter (where ${t.importFingerprint} is null and ${t.importFingerprintBlind} is null and ${t.kind} <> 'adjustment')::int`,
    })
    .from(t)
    .where(and(eq(t.userId, userId), sql`${t.importBatchId} is not null`))
    .groupBy(t.importBatchId);
  const liveByBatch = new Map(live.map((row) => [row.batchId, row]));
  const summaries = batches.map((b) => ({
    id: b.id,
    createdAt: b.createdAt,
    status: b.status as ImportStatus,
    dependentRows: b.adjustmentRows + openingChangesOf(b.options).length,
  }));

  return batches.map((b): ImportHistoryItem => {
    const counts = liveByBatch.get(b.id);
    const blocker = b.status === "completed" ? undoBlockedBy(summaries, b.id) : null;
    return {
      id: b.id,
      fileName: b.fileName,
      format: b.format as ImportFormat,
      createdAt: b.createdAt,
      status: b.status as ImportStatus,
      totalRows: b.totalRows,
      insertedRows: b.insertedRows,
      adjustmentRows: b.adjustmentRows,
      checkpointRows: b.checkpointRows,
      duplicateRows: b.duplicateRows,
      errorRows: b.errorRows,
      liveTransactions: counts?.total ?? 0,
      editedTransactions: counts?.edited ?? 0,
      blockedBy: blocker ? { id: blocker.id, fileName: batches.find((x) => x.id === blocker.id)?.fileName ?? "a later import" } : null,
    };
  });
}

type OpeningChange = { accountId: string; previousBalanceMinor: number; previousDate: string | null };

function openingChangesOf(options: unknown): OpeningChange[] {
  const changes = (options as { openingChanges?: unknown } | null)?.openingChanges;
  return Array.isArray(changes) ? (changes as OpeningChange[]) : [];
}

export type UndoResult = { deleted: number; restoredOpenings: number };

// Deletes every transaction the batch created (its adjustments included, and
// ones the user edited since), restores the opening balances it set and marks
// it undone. Saved category mappings and accounts it created are kept.
export async function undoImportCore(userId: string, batchId: string): Promise<UndoResult> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const [batch] = await tx
      .select()
      .from(financeImportBatches)
      .where(and(eq(financeImportBatches.id, batchId), eq(financeImportBatches.userId, userId)));
    if (!batch) throw new FinanceValidationError("not_found", "That import no longer exists.");
    if (batch.status !== "completed") throw new FinanceValidationError("invalid", "That import was already undone.");

    const all = await tx
      .select({
        id: financeImportBatches.id,
        createdAt: financeImportBatches.createdAt,
        status: financeImportBatches.status,
        adjustmentRows: financeImportBatches.adjustmentRows,
        options: financeImportBatches.options,
        fileName: financeImportBatches.fileName,
        fileNameEnc: financeImportBatches.fileNameEnc,
      })
      .from(financeImportBatches)
      .where(eq(financeImportBatches.userId, userId));
    const blocker = undoBlockedBy(
      all.map((b) => ({
        id: b.id,
        createdAt: b.createdAt,
        status: b.status as ImportStatus,
        dependentRows: b.adjustmentRows + openingChangesOf(b.options).length,
      })),
      batchId,
    );
    if (blocker) {
      const found = all.find((b) => b.id === blocker.id);
      const cipher = await userCipher(userId);
      const name = found
        ? (cipher.openText("FinanceImportBatch", "fileName", found.fileNameEnc, found.fileName) ?? found.fileName)
        : "a later import";
      throw new FinanceValidationError(
        "invalid",
        `${name} was imported after this one and its balance checks depend on it. Undo that import first.`,
      );
    }

    const deleted = await tx
      .delete(financeTransactions)
      .where(and(eq(financeTransactions.importBatchId, batchId), eq(financeTransactions.userId, userId)))
      .returning({ id: financeTransactions.id });

    const changes = openingChangesOf(batch.options);
    const cipher = await userCipher(userId);
    for (const change of changes) {
      await tx
        .update(financeAccounts)
        .set({
          openingBalanceMinor: change.previousBalanceMinor,
          openingBalanceMinorEnc: cipher.number("FinanceAccount", "openingBalanceMinor", change.previousBalanceMinor),
          openingDate: change.previousDate,
        })
        .where(and(eq(financeAccounts.id, change.accountId), eq(financeAccounts.userId, userId)));
    }

    await tx
      .update(financeImportBatches)
      .set({ status: "undone", undoneAt: new Date() })
      .where(and(eq(financeImportBatches.id, batchId), eq(financeImportBatches.userId, userId)));
    return { deleted: deleted.length, restoredOpenings: changes.length };
  });
}

// The same list for a route that already knows the user.
export function getImportHistoryForUser(userId: string): Promise<ImportHistoryItem[]> {
  return getImportHistory(db, userId);
}
