// Builds the finance export (spec 11 FT-SET-05 / FT-SET-06) from the database:
// the transactions in a month range, and the same ledger the Months page reads
// for the Summary sheet, so its Remaining column matches that page exactly.
// Server only (it imports exceljs).

import ExcelJS from "exceljs";
import { and, asc, between, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import { financeAccounts, financeCategories, financeTransactions } from "@/lib/db/finance-schema";
import { buildCsv } from "@/lib/finance/export-csv";
import {
  accountLabel,
  monthSheetName,
  signedAmountMinor,
  typeLabel,
  uniqueSheetName,
  type ExportRow,
} from "@/lib/finance/export-format";
import { getLedgerForUser, type LedgerExecutor } from "@/lib/finance/ledger-queries";
import { monthRange, type LedgerMonth } from "@/lib/finance/ledger";
import { monthBounds, type MonthKey } from "@/lib/finance/month";
import { TRANSACTION_KIND_VALUES, type TransactionKind } from "@/lib/finance/constants";
import { userCipher } from "@/lib/security/cipher";

export type ExportRange = {
  from: MonthKey;
  to: MonthKey;
  // Only these accounts (a transfer is included when either side is chosen).
  accountIds?: readonly string[];
};

const t = financeTransactions;
const toAccount = alias(financeAccounts, "toAccount");
const subcategory = alias(financeCategories, "subcategory");

// The transactions in the range, oldest first.
export async function getExportRows(executor: LedgerExecutor, userId: string, range: ExportRange): Promise<ExportRow[]> {
  const conditions: (SQL | undefined)[] = [
    eq(t.userId, userId),
    between(t.occurredOn, monthBounds(range.from).from, monthBounds(range.to).to),
  ];
  if (range.accountIds) {
    const ids = [...range.accountIds];
    conditions.push(ids.length > 0 ? or(inArray(t.accountId, ids), inArray(t.toAccountId, ids)) : sql`false`);
  }
  const rows = await executor
    .select({
      date: t.occurredOn,
      kind: t.kind,
      account: financeAccounts.name,
      accountEnc: financeAccounts.nameEnc,
      toAccount: toAccount.name,
      toAccountEnc: toAccount.nameEnc,
      category: financeCategories.name,
      subcategory: subcategory.name,
      description: t.description,
      descriptionEnc: t.descriptionEnc,
      amountMinor: t.amountMinor,
      amountMinorEnc: t.amountMinorEnc,
    })
    .from(t)
    .innerJoin(financeAccounts, eq(financeAccounts.id, t.accountId))
    .leftJoin(toAccount, eq(toAccount.id, t.toAccountId))
    .leftJoin(financeCategories, eq(financeCategories.id, t.categoryId))
    .leftJoin(subcategory, eq(subcategory.id, t.subcategoryId))
    .where(and(...conditions))
    .orderBy(asc(t.occurredOn), sql`${t.occurredAt} asc nulls last`, asc(t.createdAt), asc(t.id));
  const cipher = await userCipher(userId);
  return rows.map(({ amountMinorEnc, descriptionEnc, accountEnc, toAccountEnc, ...row }) => ({
    ...row,
    account: cipher.openText("FinanceAccount", "name", accountEnc, row.account) ?? row.account,
    toAccount: row.toAccount === null ? null : (cipher.openText("FinanceAccount", "name", toAccountEnc, row.toAccount) ?? row.toAccount),
    description: cipher.openText("FinanceTransaction", "description", descriptionEnc, row.description),
    kind: TRANSACTION_KIND_VALUES.includes(row.kind as TransactionKind) ? (row.kind as TransactionKind) : "expense",
    amountMinor: Number(cipher.openNumber("FinanceTransaction", "amountMinor", amountMinorEnc, row.amountMinor)),
  }));
}

// The CSV text for the range (UTF-8 BOM first).
export async function buildFinanceCsv(executor: LedgerExecutor, userId: string, range: ExportRange): Promise<string> {
  return buildCsv(await getExportRows(executor, userId, range));
}

const MONEY_FORMAT = '"₹"#,##0.00;[Red]-"₹"#,##0.00';
const DATE_FORMAT = "dd-mmm-yyyy";

function styleHeader(sheet: ExcelJS.Worksheet) {
  const header = sheet.getRow(1);
  header.font = { bold: true };
  header.alignment = { vertical: "middle" };
  header.eachCell((cell) => {
    cell.border = { bottom: { style: "thin" } };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

function isoToDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function addSummarySheet(workbook: ExcelJS.Workbook, months: readonly LedgerMonth[], showTransfers: boolean, used: Set<string>) {
  const sheet = workbook.addWorksheet(uniqueSheetName("Summary", used));
  sheet.columns = [
    { header: "Month", key: "month", width: 14 },
    { header: "Carried forward", key: "opening", width: 18 },
    { header: "Income", key: "income", width: 16 },
    { header: "Expense", key: "expense", width: 16 },
    ...(showTransfers ? [{ header: "Transfers (net)", key: "transfers", width: 16 }] : []),
    { header: "Adjustments", key: "adjustments", width: 16 },
    { header: "Remaining (closing)", key: "closing", width: 20 },
  ];
  for (const month of months) {
    const row = sheet.addRow({
      month: month.month,
      opening: month.opening / 100,
      income: month.income / 100,
      expense: month.expense / 100,
      transfers: (month.transfersIn - month.transfersOut) / 100,
      adjustments: month.adjustments / 100,
      closing: month.closing / 100,
    });
    for (let column = 2; column <= sheet.columnCount; column++) row.getCell(column).numFmt = MONEY_FORMAT;
  }
  styleHeader(sheet);
}

const MONTH_COLUMNS = [
  { header: "Date", key: "date", width: 14 },
  { header: "Type", key: "type", width: 12 },
  { header: "Account", key: "account", width: 22 },
  { header: "Category", key: "category", width: 24 },
  { header: "Sub Category", key: "subcategory", width: 22 },
  { header: "Description", key: "description", width: 38 },
  { header: "Amount", key: "amount", width: 16 },
];

function addMonthSheet(workbook: ExcelJS.Workbook, name: string, rows: readonly ExportRow[]) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = MONTH_COLUMNS;
  for (const row of rows) {
    const added = sheet.addRow({
      date: isoToDate(row.date),
      type: typeLabel(row.kind),
      account: accountLabel(row),
      category: row.category ?? "",
      subcategory: row.subcategory ?? "",
      description: row.description ?? "",
      // Positive as typed; an adjustment keeps its sign.
      amount: row.amountMinor / 100,
    });
    added.getCell("date").numFmt = DATE_FORMAT;
    added.getCell("amount").numFmt = MONEY_FORMAT;
  }
  styleHeader(sheet);
}

function addFlatSheet(workbook: ExcelJS.Workbook, rows: readonly ExportRow[], used: Set<string>) {
  const sheet = workbook.addWorksheet(uniqueSheetName("All transactions", used));
  sheet.columns = [
    { header: "date", key: "date", width: 12 },
    { header: "kind", key: "kind", width: 12 },
    { header: "account", key: "account", width: 22 },
    { header: "to_account", key: "toAccount", width: 22 },
    { header: "category", key: "category", width: 24 },
    { header: "subcategory", key: "subcategory", width: 22 },
    { header: "description", key: "description", width: 38 },
    { header: "amount", key: "amount", width: 16 },
  ];
  for (const row of rows) {
    const added = sheet.addRow({
      date: row.date,
      kind: row.kind,
      account: row.account,
      toAccount: row.toAccount ?? "",
      category: row.category ?? "",
      subcategory: row.subcategory ?? "",
      description: row.description ?? "",
      amount: signedAmountMinor(row) / 100,
    });
    added.getCell("amount").numFmt = MONEY_FORMAT;
  }
  styleHeader(sheet);
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: 8 } };
}

// The workbook: Summary, one sheet per month that has transactions, and a flat
// "All transactions" sheet. Pure: the rows and the ledger months are already
// loaded, so it can be tested without a database.
export async function renderFinanceWorkbook(
  rows: readonly ExportRow[],
  months: readonly LedgerMonth[],
  range: ExportRange,
): Promise<ArrayBuffer | Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Task Tracker";
  workbook.created = new Date();
  const used = new Set<string>();

  addSummarySheet(workbook, months, range.accountIds !== undefined, used);

  const byMonth = new Map<MonthKey, ExportRow[]>();
  for (const row of rows) {
    const key = row.date.slice(0, 7) as MonthKey;
    const list = byMonth.get(key);
    if (list) list.push(row);
    else byMonth.set(key, [row]);
  }
  for (const month of monthRange(range.from, range.to).filter((key) => byMonth.has(key))) {
    addMonthSheet(workbook, monthSheetName(month, used), byMonth.get(month) ?? []);
  }
  addFlatSheet(workbook, rows, used);
  return workbook.xlsx.writeBuffer();
}

// `currentMonthKey` is the last month built.
export async function buildFinanceWorkbook(
  executor: LedgerExecutor,
  userId: string,
  range: ExportRange,
  currentMonthKey: MonthKey,
): Promise<ArrayBuffer | Buffer> {
  const [rows, ledger] = await Promise.all([
    getExportRows(executor, userId, range),
    getLedgerForUser(executor, userId, {
      from: range.from,
      to: range.to,
      accountIds: range.accountIds,
      currentMonth: currentMonthKey,
    }),
  ]);
  return renderFinanceWorkbook(rows, ledger.total, range);
}
