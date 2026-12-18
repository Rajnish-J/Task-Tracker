// Checks finance spec 12 (Excel import) against a live database and the two
// anonymised workbooks in lib/finance/__tests__/import/fixtures. Works inside one temporary user
// (finance-import-<id>@example.invalid) whose rows cascade away; it is deleted
// in `finally` even when a check fails.
//
// Run with:  npm run db:finance:import   (after npm run db:finance)
import "./use-admin-db";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createId } from "@paralleldrive/cuid2";
import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeImportBatches, financeTransactions, financeCategoryMappings, user } from "@/lib/db/schema";
import { CREATE_ACCOUNT, type ImportDecisions } from "@/lib/finance/import/decisions";
import { FinanceValidationError } from "@/lib/finance/errors";
import type { ImportPreview } from "@/lib/finance/import/preview-types";
import { getImportHistory, undoImportCore } from "@/lib/finance/import/history";
import { commitImport, previewImport } from "@/lib/finance/import/service";
import { buildFinanceWorkbook } from "@/lib/finance/export";
import { getAccountBalancesForUser, getLedgerForUser } from "@/lib/finance/ledger-queries";
import { completeFinanceSetupCore } from "@/lib/finance/mutations";
import { completeSetupSchema } from "@/lib/finance/schemas";
import { normalizeFinanceName } from "@/lib/finance/text";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const root = process.cwd();
// The anonymised copies of the two workbooks (scripts/make-import-fixtures.ts).
const FIXTURES = "lib/finance/__tests__/import/fixtures";
const FILE_A = `${FIXTURES}/monthly-sheets.xlsx`;
const FILE_B = `${FIXTURES}/money-manager.xlsx`;

function load(name: string) {
  const bytes = readFileSync(join(root, name));
  return { fileName: name.split("/").pop() as string, buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}

async function counts(userId: string) {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(financeTransactions)
    .where(eq(financeTransactions.userId, userId));
  return row.n;
}

async function balances(userId: string) {
  const accounts = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  const byId = await getAccountBalancesForUser(db, userId, "2026-11-28");
  return Object.fromEntries(accounts.map((a) => [a.name, byId[a.id]]));
}

function withSheets(preview: ImportPreview, patch: Partial<ImportDecisions> = {}, skip: string[] = []): ImportDecisions {
  return {
    ...preview.decisions,
    ...patch,
    options: { ...preview.decisions.options, sheets: preview.decisions.options.sheets.filter((s) => !skip.includes(s)) },
  };
}

async function run(userId: string) {
  await completeFinanceSetupCore(userId, completeSetupSchema.parse({ mode: "import" }));
  const [bank] = await db.select().from(financeAccounts).where(eq(financeAccounts.userId, userId));
  report(bank?.name === "Bank", "setup (import) created the Bank account");

  // --- File A: preview then commit ----------------------------------------
  const a = load(FILE_A);
  const previewA = await previewImport(userId, { ...a, decisions: null });
  report(previewA.format === "monthly_sheets" && previewA.sheets.length === 21, "File A detected: monthly sheets, 21 sheets");
  const decisionsA = withSheets(previewA, {}, ["Aug 2026"]);
  const reviewA = await previewImport(userId, { ...a, decisions: decisionsA });
  report(reviewA.blockers.length === 0, "File A maps completely with the defaults (no blockers)", reviewA.blockers.join("; "));
  report(
    reviewA.counts.newRows === 952 && reviewA.counts.checkpoints === 4 && reviewA.counts.errors === 0 && reviewA.counts.possibleDuplicates === 0,
    "File A preview: 952 new, 4 checkpoints, 0 duplicates, 0 errors",
    JSON.stringify(reviewA.counts),
  );
  report((await counts(userId)) === 0, "preview wrote no transactions");

  const resultA = await commitImport(userId, { ...a, fileHash: reviewA.fileHash, decisions: decisionsA });
  report(resultA.inserted === 952 && resultA.adjustments === 3, "File A committed: 952 inserted, 3 adjustments", JSON.stringify(resultA));
  report((await counts(userId)) === 955, "955 rows in the ledger (952 + 3 adjustments)");

  // --- A tampered or changed file is refused ---------------------------------
  let refused = false;
  try {
    await commitImport(userId, { ...a, fileHash: "0".repeat(64), decisions: decisionsA });
  } catch (error) {
    refused = error instanceof FinanceValidationError && /changed since preview/.test(error.message);
  }
  report(refused, "a commit whose file hash differs is refused");

  // --- File B: Accounts → Bank (alias), create Cash ---------------------------
  const b = load(FILE_B);
  const previewB = await previewImport(userId, { ...b, decisions: null });
  const decisionsB = withSheets(previewB, { accounts: { [normalizeFinanceName("Cash")]: CREATE_ACCOUNT } });
  const reviewB = await previewImport(userId, { ...b, decisions: decisionsB });
  report(
    reviewB.counts.newRows === 206 && reviewB.counts.checkpoints === 2 && reviewB.counts.possibleDuplicates === 0 && reviewB.counts.errors === 0,
    "File B preview: 206 new, 2 checkpoints, 0 duplicates, 0 errors",
    JSON.stringify(reviewB.counts),
  );
  const resultB = await commitImport(userId, { ...b, fileHash: reviewB.fileHash, decisions: decisionsB });
  report(resultB.inserted === 206 && resultB.openings === 1 && resultB.createdAccounts === 1, "File B committed: 206 inserted, Cash opening, Cash created", JSON.stringify(resultB));

  const closing = await balances(userId);
  report(closing.Bank === 26_317_000, "Bank closing balance ₹2,63,170.00", String(closing.Bank));
  report(closing.Cash === 254_900, "Cash closing balance ₹2,549.00", String(closing.Cash));

  // --- The Months ledger: Oct 2024 to Feb 2025 is a gap with ₹174 carried through ---
  const ledger = await getLedgerForUser(db, userId, { from: "2024-08", to: "2026-11", currentMonth: "2026-12" });
  const gaps = ledger.total.filter((m) => m.month >= "2024-10" && m.month <= "2025-02");
  report(
    gaps.length === 5 && gaps.every((m) => m.isGap && m.opening === 17_400 && m.closing === 17_400),
    "Oct 2024 to Feb 2025 are gap months carrying ₹174",
    JSON.stringify(gaps.map((m) => [m.month, m.isGap, m.closing])),
  );

  // --- Saved mappings ------------------------------------------------------------
  const saved = await db.select().from(financeCategoryMappings).where(eq(financeCategoryMappings.userId, userId));
  report(saved.length > 10, "the mappings used were saved", `${saved.length} saved`);
  const again = await previewImport(userId, { ...b, decisions: null });
  report(
    again.categoryMappings.every((m) => m.origin === "saved" || m.origin === "checkpoint"),
    "a second Money Manager import shows every mapping as Saved",
  );

  // --- Re-import inserts nothing ---------------------------------------------------
  const before = await counts(userId);
  const reviewAgain = await previewImport(userId, { ...b, decisions: decisionsB });
  report(reviewAgain.counts.newRows === 0 && reviewAgain.counts.alreadyImported === 206, "File B again: 0 new, 206 already imported", JSON.stringify(reviewAgain.counts));
  const resultAgain = await commitImport(userId, { ...b, fileHash: reviewAgain.fileHash, decisions: decisionsB });
  report(resultAgain.inserted === 0 && resultAgain.adjustments === 0 && resultAgain.openings === 0, "committing File B again inserts nothing");
  const resultAgainA = await commitImport(userId, { ...a, fileHash: reviewA.fileHash, decisions: decisionsA });
  report(resultAgainA.inserted === 0 && resultAgainA.adjustments === 0, "committing File A again inserts nothing");
  report((await counts(userId)) === before, "the ledger is unchanged after re-importing");

  const batches = await db.select({ n: sql<number>`count(*)::int` }).from(financeImportBatches).where(eq(financeImportBatches.userId, userId));
  report(batches[0].n >= 2, "each commit wrote an import batch", String(batches[0].n));
  const [openings] = await db
    .select({ balance: financeAccounts.openingBalanceMinor, date: financeAccounts.openingDate })
    .from(financeAccounts)
    .where(and(eq(financeAccounts.userId, userId), eq(financeAccounts.name, "Cash")));
  report(openings?.balance === 475_000 && openings?.date === "2026-08-01", "Cash opening balance ₹4,750 on 2026-08-01");

  // --- Round trip: export, then import the export (FT-SET-05 / FT-IMPORT-06) ---------
  const exported = await buildFinanceWorkbook(db, userId, { from: "2024-08", to: "2026-11" }, "2026-12");
  const exportBytes = new Uint8Array(exported as ArrayBuffer);
  const exportFile = {
    fileName: "export.xlsx",
    buffer: exportBytes.buffer.slice(exportBytes.byteOffset, exportBytes.byteOffset + exportBytes.byteLength) as ArrayBuffer,
  };
  const exportPreview = await previewImport(userId, { ...exportFile, decisions: null });
  const exportReview = await previewImport(userId, { ...exportFile, decisions: exportPreview.decisions });
  report(exportPreview.format === "monthly_sheets", "the app's own export is detected as monthly sheets");
  report(
    exportReview.blockers.length === 0 && exportReview.counts.newRows === 0 && exportReview.counts.errors === 0,
    "re-importing an export inserts 0 rows",
    JSON.stringify(exportReview.counts),
  );

  await undoSection(userId, resultA.batchId, resultB.batchId);
}

async function rejectsWith(promise: Promise<unknown>, pattern: RegExp): Promise<boolean> {
  try {
    await promise;
    return false;
  } catch (error) {
    return error instanceof FinanceValidationError && pattern.test(error.message);
  }
}

// --- History and undo (FT-IMPORT-08) ----------------------------------------------
async function undoSection(userId: string, batchA: string, batchB: string) {
  const history = await getImportHistory(db, userId);
  const itemA = history.find((h) => h.id === batchA);
  const itemB = history.find((h) => h.id === batchB);
  report(itemA?.liveTransactions === 955 && itemB?.liveTransactions === 207, "history counts what undo would delete", `${itemA?.liveTransactions}/${itemB?.liveTransactions}`);
  report(itemA?.blockedBy?.id === batchB && itemB?.blockedBy === null, "File A can't be undone while File B depends on it");
  report(await rejectsWith(undoImportCore(userId, batchA), /Undo .* first/), "undoing File A first is refused");

  // An edit clears the fingerprint; the history warns about it.
  const [edited] = await db
    .select({ id: financeTransactions.id })
    .from(financeTransactions)
    .where(and(eq(financeTransactions.userId, userId), eq(financeTransactions.importBatchId, batchB), eq(financeTransactions.kind, "expense")))
    .limit(1);
  await db.update(financeTransactions).set({ description: "edited", importFingerprint: null }).where(eq(financeTransactions.id, edited.id));
  const afterEdit = (await getImportHistory(db, userId)).find((h) => h.id === batchB);
  report(afterEdit?.editedTransactions === 1, "history warns that 1 transaction was edited after import");

  const undoB = await undoImportCore(userId, batchB);
  report(undoB.deleted === 207 && undoB.restoredOpenings === 1, "undo File B deletes 207 rows (the edited one too) and restores 1 opening", JSON.stringify(undoB));
  const [cash] = await db.select().from(financeAccounts).where(and(eq(financeAccounts.userId, userId), eq(financeAccounts.name, "Cash")));
  report(cash.openingBalanceMinor === 0 && cash.openingDate === null, "Cash opening balance restored to none");
  report((await counts(userId)) === 955, "the ledger is back to File A's 955 rows");
  const [batchRow] = await db.select().from(financeImportBatches).where(eq(financeImportBatches.id, batchB));
  report(batchRow.status === "undone" && batchRow.undoneAt !== null, "the batch is marked undone");
  report(await rejectsWith(undoImportCore(userId, batchB), /already undone/), "undoing twice is refused");
  const saved = await db.select().from(financeCategoryMappings).where(eq(financeCategoryMappings.userId, userId));
  report(saved.length > 10, "saved category mappings survive an undo");

  const undoA = await undoImportCore(userId, batchA);
  report(undoA.deleted === 955, "undo File A deletes 955 rows", JSON.stringify(undoA));
  report((await counts(userId)) === 0, "every transaction from both imports is gone");
  const [bankAfter] = await db.select().from(financeAccounts).where(and(eq(financeAccounts.userId, userId), eq(financeAccounts.name, "Bank")));
  report(bankAfter.openingBalanceMinor === 0 && bankAfter.openingDate === null, "Bank's opening balance is untouched");

  // The same file imports again cleanly after an undo.
  const a = load(FILE_A);
  const preview = await previewImport(userId, { ...a, decisions: null });
  const decisions = withSheets(preview, {}, ["Aug 2026"]);
  const review = await previewImport(userId, { ...a, decisions });
  report(review.counts.newRows === 952 && review.counts.alreadyImported === 0, "after undo, File A is all new again", JSON.stringify(review.counts));
}

async function main() {
  const userId = `finance-import-${createId()}`;
  await db.insert(user).values({ id: userId, name: "Finance import check", email: `${userId}@example.invalid` });
  try {
    await run(userId);
  } finally {
    await db.delete(user).where(eq(user.id, userId));
  }
  console.log(failures === 0 ? "All checks passed." : `${failures} check(s) failed.`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
