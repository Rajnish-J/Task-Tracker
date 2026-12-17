// The import service (spec 12 FT-IMPORT-07): previewImport shows what a commit
// would do, commitImport does it in one transaction. Both re-parse the uploaded
// file on the server and call the same buildPlan, so the review is exactly
// what is inserted. Server only.

import { createHash } from "node:crypto";

import { createId } from "@paralleldrive/cuid2";
import { and, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeAccounts,
  financeImportBatches,
  financeSettings,
  financeTransactions,
} from "@/lib/db/finance-schema";
import type { ImportFormat, TransactionKind } from "@/lib/finance/constants";
import { FinanceValidationError } from "@/lib/finance/errors";
import { detectFormat } from "@/lib/finance/import/detect";
import { emptyDecisions, type ImportDecisions } from "@/lib/finance/import/decisions";
import {
  collectMappingKeys,
  collectSourceAccounts,
  mappingKeyId,
  resolveAccounts,
  resolveMappings,
  type MappingContext,
} from "@/lib/finance/import/mapping";
import { loadAccountRefs, loadMappingContext, saveMappings, seedCategoriesIfEmpty } from "@/lib/finance/import/mapping-db";
import { parseMoneyManager } from "@/lib/finance/import/money-manager";
import { parseMonthlySheets } from "@/lib/finance/import/monthly-sheets";
import { buildPlan, NEW_ACCOUNT_PREFIX, type ExistingTransaction, type Plan, type PlanAccount } from "@/lib/finance/import/plan";
import type {
  AccountMappingView,
  CategoryMappingView,
  ImportPreview,
  ImportResult,
  MonthCheck,
  PreviewRow,
} from "@/lib/finance/import/preview-types";
import type { ParsedSource, SourceRow } from "@/lib/finance/import/types";
import { readWorkbook } from "@/lib/finance/import/xlsx";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { lockUserLedger, type Tx } from "@/lib/finance/mutations";
import { normalizeFinanceName } from "@/lib/finance/text";
import { userCipher } from "@/lib/security/cipher";

const CHANGED = "The file changed since preview. Please re-upload.";
const INSERT_CHUNK = 500;
const MAX_ERRORS_STORED = 200;

type Parsed = { parsed: ParsedSource; fileHash: string };

async function parseUpload(buffer: ArrayBuffer): Promise<Parsed> {
  const workbook = await readWorkbook(buffer);
  const format = detectFormat(workbook);
  const parsed = format === "money_manager" ? parseMoneyManager(workbook) : parseMonthlySheets(workbook);
  return { parsed, fileHash: createHash("sha256").update(new Uint8Array(buffer)).digest("hex") };
}

// --- What the database holds --------------------------------------------------

async function loadAccounts(executor: LedgerExecutor, userId: string): Promise<PlanAccount[]> {
  const rows = await executor
    .select({
      id: financeAccounts.id,
      name: financeAccounts.name,
      nameEnc: financeAccounts.nameEnc,
      openingBalanceMinor: financeAccounts.openingBalanceMinor,
      openingBalanceMinorEnc: financeAccounts.openingBalanceMinorEnc,
      openingDate: financeAccounts.openingDate,
    })
    .from(financeAccounts)
    // Archived accounts keep counting in history, so they stay in the ledger
    // maths, but can't be chosen as a target (see loadAccountRefs).
    .where(eq(financeAccounts.userId, userId));
  const cipher = await userCipher(userId);
  return rows.map(({ openingBalanceMinorEnc, nameEnc, ...row }) => ({
    ...row,
    name: cipher.openText("FinanceAccount", "name", nameEnc, row.name) ?? row.name,
    openingBalanceMinor: Number(
      cipher.openNumber("FinanceAccount", "openingBalanceMinor", openingBalanceMinorEnc, row.openingBalanceMinor),
    ),
  }));
}

async function loadExisting(executor: LedgerExecutor, userId: string): Promise<ExistingTransaction[]> {
  const t = financeTransactions;
  const rows = await executor
    .select({
      id: t.id,
      date: t.occurredOn,
      kind: t.kind,
      amountMinor: t.amountMinor,
      amountMinorEnc: t.amountMinorEnc,
      accountId: t.accountId,
      toAccountId: t.toAccountId,
      description: t.description,
      descriptionEnc: t.descriptionEnc,
      fingerprint: t.importFingerprint,
      fingerprintBlind: t.importFingerprintBlind,
    })
    .from(t)
    .where(eq(t.userId, userId));
  const cipher = await userCipher(userId);
  return rows.map(({ amountMinorEnc, descriptionEnc, fingerprintBlind, fingerprint, ...row }) => ({
    ...row,
    // Compared in blind form: legacy plaintext fingerprints are keyed on load.
    fingerprint: fingerprintBlind ?? (fingerprint ? cipher.blind("FinanceTransaction", "importFingerprintBlind", fingerprint) : null),
    kind: row.kind as TransactionKind,
    amountMinor: Number(cipher.openNumber("FinanceTransaction", "amountMinor", amountMinorEnc, row.amountMinor)),
    description: cipher.openText("FinanceTransaction", "description", descriptionEnc, row.description) ?? "",
  }));
}

async function defaultAccountId(executor: LedgerExecutor, userId: string): Promise<string | null> {
  const [settings] = await executor
    .select({ id: financeSettings.defaultAccountId })
    .from(financeSettings)
    .where(eq(financeSettings.userId, userId));
  return settings?.id ?? null;
}

// --- Decisions -----------------------------------------------------------------

// Fills the blanks of a first preview: every data sheet, the default account.
function withDefaults(parsed: ParsedSource, decisions: ImportDecisions | null, defaultAccount: string | null): ImportDecisions {
  const base = decisions ?? emptyDecisions();
  const dataSheets = parsed.sheets.filter((s) => s.isData).map((s) => s.name);
  const known = new Set(dataSheets);
  const chosen = decisions ? base.options.sheets.filter((name) => known.has(name)) : dataSheets;
  return {
    ...base,
    options: {
      sheets: chosen,
      from: base.options.from,
      to: base.options.to,
      defaultAccountId: decisions ? base.options.defaultAccountId : defaultAccount,
    },
  };
}

// A decision that names a row, sheet or file that isn't there means the file
// changed between preview and commit.
function assertDecisionsMatch(parsed: ParsedSource, decisions: ImportDecisions): void {
  const keys = new Set(parsed.rows.map((r) => `${r.sheet}!${r.rowNumber}`));
  const known = new Set(parsed.sheets.map((s) => s.name));
  const stray =
    Object.keys(decisions.include).some((key) => !keys.has(key)) ||
    decisions.asIncome.some((key) => !keys.has(key)) ||
    decisions.options.sheets.some((name) => !known.has(name));
  if (stray) throw new FinanceValidationError("import_changed", CHANGED);
}

// --- Preview --------------------------------------------------------------------

const SUMMARY_MONTH = /^([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function summaryMonth(label: string): string | null {
  const match = SUMMARY_MONTH.exec(label.trim());
  if (!match) return null;
  const month = MONTHS.indexOf(match[1].toLowerCase()) + 1;
  return month > 0 ? `${match[2]}-${String(month).padStart(2, "0")}` : null;
}

function monthChecks(parsed: ParsedSource, plan: Plan, selected: readonly SourceRow[]): MonthCheck[] {
  const source = new Map<string, { income: number; expense: number }>();
  for (const row of selected) {
    if (row.kind === "transfer") continue;
    const month = row.date.slice(0, 7);
    const entry = source.get(month) ?? { income: 0, expense: 0 };
    if (row.kind === "income") entry.income += row.amountMinor;
    else entry.expense += row.amountMinor;
    source.set(month, entry);
  }
  const summary = new Map<string, { income: number; expense: number }>();
  for (const row of parsed.summary) {
    const month = summaryMonth(row.label);
    if (month) summary.set(month, { income: row.incomeMinor, expense: row.expenseMinor });
  }
  const totals = new Map(plan.months.map((m) => [m.month, m]));
  const months = new Set([...totals.keys(), ...source.keys()]);
  return [...months].sort().map((month): MonthCheck => {
    const t = totals.get(month) ?? { month, incomeMinor: 0, spentMinor: 0 };
    const s = source.get(month) ?? { income: 0, expense: 0 };
    const sum = summary.get(month) ?? null;
    return {
      ...t,
      summaryIncomeMinor: sum?.income ?? null,
      summaryExpenseMinor: sum?.expense ?? null,
      sourceIncomeMinor: s.income,
      sourceExpenseMinor: s.expense,
      matchesSummary: sum ? sum.income === s.income && sum.expense === s.expense : null,
    };
  });
}

export async function previewImport(
  userId: string,
  input: { fileName: string; buffer: ArrayBuffer; decisions: ImportDecisions | null },
): Promise<ImportPreview> {
  const { parsed, fileHash } = await parseUpload(input.buffer);

  // A first import with no categories gets the default set, so the mapping has
  // something to land on. Idempotent and the user's own rows.
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    await seedCategoriesIfEmpty(tx, userId);
  });

  const [accounts, accountOptions, mapping, existing, settingsDefault] = await Promise.all([
    loadAccounts(db, userId),
    loadAccountRefs(db, userId),
    loadMappingContext(db, userId),
    loadExisting(db, userId),
    defaultAccountId(db, userId),
  ]);
  const decisions = withDefaults(parsed, input.decisions, settingsDefault);
  if (input.decisions) assertDecisionsMatch(parsed, decisions);

  const cipher = await userCipher(userId);
  const fingerprintKey = (f: string) => cipher.blind("FinanceTransaction", "importFingerprintBlind", f) ?? f;
  const plan = buildPlan({ parsed, decisions, accounts, mapping, existing, fingerprintKey });
  const selected = parsed.rows.filter(
    (row) =>
      decisions.options.sheets.includes(row.sheet) &&
      (!decisions.options.from || row.date >= decisions.options.from) &&
      (!decisions.options.to || row.date <= decisions.options.to),
  );

  const accountNames = new Map<string, string>([
    ...accounts.map((a): [string, string] => [a.id, a.name]),
    ...plan.newAccounts.map((a): [string, string] => [a.tempId, a.name]),
  ]);
  const nameOf = (id: string | null) => (id ? (accountNames.get(id) ?? "") : "");
  const categoryNames = new Map(mapping.categories.map((c) => [c.id, c.name]));

  const rows: PreviewRow[] = plan.rows.map((row) => ({
    key: row.key,
    sheet: row.source.sheet,
    rowNumber: row.source.rowNumber,
    date: row.source.date,
    kind: row.source.kind,
    category: row.categoryId ? (categoryNames.get(row.categoryId) ?? "") : row.source.sourceCategory,
    subcategory: row.subcategoryId ? (categoryNames.get(row.subcategoryId) ?? null) : row.source.sourceSubcategory,
    description: row.source.description,
    amountMinor: row.source.amountMinor,
    account: nameOf(row.accountId) || (row.source.sourceAccount ?? ""),
    toAccount: row.toAccountId ? nameOf(row.toAccountId) : row.source.targetAccount,
    status: row.status,
    included: row.included,
    message: row.message,
    match: row.match ? { date: row.match.date, description: row.match.description, amountMinor: row.match.amountMinor } : null,
    checkpoint: row.checkpoint
      ? {
          outcome: row.checkpoint.outcome,
          recordedMinor: row.checkpoint.recordedMinor,
          computedMinor: row.checkpoint.computedMinor,
          differenceMinor: row.checkpoint.differenceMinor,
        }
      : null,
  }));

  return {
    fileName: input.fileName,
    fileHash,
    format: parsed.format,
    sheets: parsed.sheets,
    hasSummary: parsed.summary.length > 0,
    dateRange: parsed.rows.length
      ? parsed.rows.reduce(
          (range, row) => ({ min: row.date < range.min ? row.date : range.min, max: row.date > range.max ? row.date : range.max }),
          { min: parsed.rows[0].date, max: parsed.rows[0].date },
        )
      : null,
    decisions,
    categories: mapping.categories as ImportPreview["categories"],
    accountOptions,
    categoryMappings: categoryMappingViews(selected, mapping, decisions),
    accountMappings: accountMappingViews(selected, accountOptions, decisions),
    rows,
    counts: plan.counts,
    months: monthChecks(parsed, plan, selected),
    blockers: plan.blockers,
    errors: plan.errors,
    warnings: parsed.warnings.filter((w) => decisions.options.sheets.includes(w.sheet)),
  };
}

function categoryMappingViews(rows: readonly SourceRow[], mapping: MappingContext, decisions: ImportDecisions): CategoryMappingView[] {
  const usage = collectMappingKeys(rows);
  const resolved = resolveMappings(usage.map((u) => u.key), mapping);
  return usage.map((u, i): CategoryMappingView => {
    const picked = decisions.categories[mappingKeyId(u.key)];
    const r = resolved[i];
    if (picked) return { usage: u, origin: "saved", choice: picked };
    return {
      usage: u,
      origin: r.origin,
      choice: r.categoryId ? { categoryId: r.categoryId, subcategoryId: r.subcategoryId } : null,
    };
  });
}

function accountMappingViews(
  rows: readonly SourceRow[],
  options: readonly { id: string; name: string }[],
  decisions: ImportDecisions,
): AccountMappingView[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    for (const name of [row.sourceAccount, row.targetAccount]) {
      if (name) counts.set(normalizeFinanceName(name), (counts.get(normalizeFinanceName(name)) ?? 0) + 1);
    }
  }
  return resolveAccounts(collectSourceAccounts(rows), options).map((a): AccountMappingView => {
    const normal = normalizeFinanceName(a.source);
    const chosen = decisions.accounts[normal];
    return { source: a.source, count: counts.get(normal) ?? 0, target: chosen ?? a.accountId, origin: a.origin };
  });
}

// --- Commit ---------------------------------------------------------------------

const wallClock = (date: string, time: string | null): Date | null =>
  time ? new Date(`${date}T${time}Z`) : null;

export async function commitImport(
  userId: string,
  input: { fileName: string; buffer: ArrayBuffer; fileHash: string; decisions: ImportDecisions },
): Promise<ImportResult> {
  const { parsed, fileHash } = await parseUpload(input.buffer);
  if (fileHash !== input.fileHash) throw new FinanceValidationError("import_changed", CHANGED);
  assertDecisionsMatch(parsed, input.decisions);
  const decisions = input.decisions;

  return db.transaction(async (tx: Tx) => {
    await lockUserLedger(tx, userId);
    await seedCategoriesIfEmpty(tx, userId);

    const [accounts, mapping, existing] = await Promise.all([
      loadAccounts(tx, userId),
      loadMappingContext(tx, userId),
      loadExisting(tx, userId),
    ]);
    const cipher = await userCipher(userId);
    const fingerprintKey = (f: string) => cipher.blind("FinanceTransaction", "importFingerprintBlind", f) ?? f;
    const first = buildPlan({ parsed, decisions, accounts, mapping, existing, fingerprintKey });
    if (first.blockers.length > 0) throw new FinanceValidationError("invalid", first.blockers[0]);

    // Final ids first, so the fingerprints use the accounts' real ids.
    const newAccountIds = Object.fromEntries(first.newAccounts.map((a) => [a.tempId.slice(NEW_ACCOUNT_PREFIX.length), createId()]));
    const plan = buildPlan({ parsed, decisions, accounts, mapping, existing, newAccountIds, fingerprintKey });

    if (plan.newAccounts.length > 0) {
      const [{ next }] = await tx
        .select({ next: sql<number>`coalesce(max(${financeAccounts.sortOrder}), -1) + 1` })
        .from(financeAccounts)
        .where(eq(financeAccounts.userId, userId));
      await tx.insert(financeAccounts).values(
        plan.newAccounts.map((account, i) => ({
          id: account.tempId,
          userId,
          name: account.name,
          nameEnc: cipher.text("FinanceAccount", "name", account.name),
          nameBlind: cipher.blind("FinanceAccount", "nameBlind", normalizeFinanceName(account.name)),
          nameNormalized: normalizeFinanceName(account.name),
          type: /cash/i.test(account.name) ? "cash" : "bank",
          sortOrder: Number(next) + i,
        })),
      );
      await tx
        .update(financeSettings)
        .set({ defaultAccountId: plan.newAccounts[0].tempId })
        .where(and(eq(financeSettings.userId, userId), isNull(financeSettings.defaultAccountId)));
    }

    const openingChanges = plan.openings.map((o) => {
      const before = accounts.find((a) => a.id === o.accountId);
      return {
        accountId: o.accountId,
        previousBalanceMinor: before?.openingBalanceMinor ?? 0,
        previousDate: before?.openingDate ?? null,
      };
    });
    const c = plan.counts;
    const [batch] = await tx
      .insert(financeImportBatches)
      .values({
        userId,
        fileName: input.fileName.slice(0, 200),
        fileNameEnc: cipher.text("FinanceImportBatch", "fileName", input.fileName.slice(0, 200)),
        format: parsed.format as ImportFormat,
        options: {
          sheets: decisions.options.sheets,
          from: decisions.options.from,
          to: decisions.options.to,
          defaultAccountId: decisions.options.defaultAccountId,
          fileHash,
          openingChanges,
          createdAccountIds: plan.newAccounts.map((a) => a.tempId),
        },
        totalRows: c.considered,
        insertedRows: plan.transactions.length,
        skippedRows: c.excluded,
        duplicateRows: c.alreadyImported + c.possibleDuplicates,
        checkpointRows: c.checkpoints,
        adjustmentRows: plan.adjustments.length,
        errorRows: c.errors,
        errors: plan.errors.slice(0, MAX_ERRORS_STORED),
        errorsEnc: cipher.json("FinanceImportBatch", "errors", plan.errors.slice(0, MAX_ERRORS_STORED)),
      })
      .returning({ id: financeImportBatches.id });

    const values = [...plan.transactions, ...plan.adjustments].map((t) => ({
      userId,
      kind: t.kind,
      accountId: t.accountId,
      toAccountId: t.toAccountId,
      categoryId: t.categoryId,
      subcategoryId: t.subcategoryId,
      amountMinor: t.amountMinor,
      amountMinorEnc: cipher.number("FinanceTransaction", "amountMinor", t.amountMinor),
      occurredOn: t.date,
      occurredAt: wallClock(t.date, t.time),
      description: t.description === "" ? null : t.description,
      descriptionEnc: cipher.text("FinanceTransaction", "description", t.description === "" ? null : t.description),
      importBatchId: batch.id,
      importFingerprint: t.fingerprint,
      importFingerprintBlind: t.fingerprint ? fingerprintKey(t.fingerprint) : null,
    }));
    for (let i = 0; i < values.length; i += INSERT_CHUNK) {
      await tx.insert(financeTransactions).values(values.slice(i, i + INSERT_CHUNK));
    }

    for (const opening of plan.openings) {
      await tx
        .update(financeAccounts)
        .set({
          openingBalanceMinor: opening.balanceMinor,
          openingBalanceMinorEnc: cipher.number("FinanceAccount", "openingBalanceMinor", opening.balanceMinor),
          openingDate: opening.date,
        })
        .where(and(eq(financeAccounts.id, opening.accountId), eq(financeAccounts.userId, userId)));
    }
    await saveMappings(tx, userId, plan.mappingsUsed);

    return {
      batchId: batch.id,
      fileName: input.fileName,
      inserted: plan.transactions.length,
      adjustments: plan.adjustments.length,
      openings: plan.openings.length,
      matches: c.matches,
      duplicates: c.alreadyImported + c.possibleDuplicates,
      errors: c.errors,
      createdAccounts: plan.newAccounts.length,
    };
  });
}

