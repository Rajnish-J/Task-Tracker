// Checks finance spec 12 (Excel import) against a live database and the two
// real workbooks at the repo root. Works inside one temporary user
// (finance-import-<id>@example.invalid) whose rows cascade away; it is deleted
// in `finally` even when a check fails.
//
// Run with:  npm run db:finance:import   (after npm run db:finance)
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { createId } from "@paralleldrive/cuid2";
import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeAccounts, financeImportBatches, financeTransactions, financeCategoryMappings, user } from "@/lib/db/schema";
import { CREATE_ACCOUNT, type ImportDecisions } from "@/lib/finance/import/decisions";
import { FinanceValidationError } from "@/lib/finance/errors";
import type { ImportPreview } from "@/lib/finance/import/preview-types";
import { commitImport, previewImport } from "@/lib/finance/import/service";
import { getAccountBalancesForUser } from "@/lib/finance/ledger-queries";
import { completeFinanceSetupCore } from "@/lib/finance/mutations";
import { completeSetupSchema } from "@/lib/finance/schemas";
import { normalizeFinanceName } from "@/lib/finance/text";

let failures = 0;

function report(ok: boolean, label: string, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "PASS" : "FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const root = process.cwd();
const FILE_A = "Complete_Income_Expense_Tracker_By_Month.xlsx";
const FILE_B = "Money_Manager_28-11-26.xlsx";

function load(name: string) {
  const bytes = readFileSync(join(root, name));
  return { fileName: name, buffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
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
