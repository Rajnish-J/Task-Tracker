// Adapter A (spec 12 FT-IMPORT-02): "Complete_Income_Expense_Tracker_By_Month"
// and anything shaped like it, one sheet per month with the columns
// Date | Type | Category | Sub Category | Description | Amount.
//
// The workbook this app exports has the same layout plus an Account column and
// signed amounts, so it re-imports through the same adapter.

import { cellText, parseAmountMinor, parseDateCell } from "@/lib/finance/import/cells";
import { findHeader, MONTHLY_REQUIRED } from "@/lib/finance/import/detect";
import type { ParsedSource, SourceKind, SourceRow, SummaryRow } from "@/lib/finance/import/types";
import type { Cell, WorkbookData, WorksheetData } from "@/lib/finance/import/xlsx";
import { toMinor } from "@/lib/finance/money";

const SUMMARY_SHEET = /^summary$/i;
const MONTH_SHEET = /^([A-Za-z]{3})[A-Za-z]*\s+(\d{4})$/;
const MONTH_ABBREVIATIONS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

// "Aug 2026" → "2026-08"; null for a sheet not named like a month.
function sheetMonth(name: string): string | null {
  const match = MONTH_SHEET.exec(name.trim());
  if (!match) return null;
  const month = MONTH_ABBREVIATIONS.indexOf(match[1].toLowerCase()) + 1;
  return month > 0 ? `${match[2]}-${String(month).padStart(2, "0")}` : null;
}

function isBlank(row: readonly Cell[]): boolean {
  return row.every((cell) => cell === null || (typeof cell === "string" && cell.trim() === ""));
}

function kindOf(raw: string): SourceKind | "adjustment" | null {
  const value = raw.toLowerCase();
  if (value === "income" || value === "expense" || value === "transfer" || value === "adjustment") return value;
  return null;
}

function parseSheet(sheet: WorksheetData, out: ParsedSource): void {
  const header = findHeader(sheet, MONTHLY_REQUIRED);
  if (!header) return;
  const { columns, rowIndex: headerRow } = header;
  const col = (name: string) => columns.get(name) as number;
  const accountCol = columns.get("account");
  const month = sheetMonth(sheet.name);
  const signed = accountCol !== undefined;

  for (let i = headerRow + 1; i < sheet.rows.length; i += 1) {
    const cells = sheet.rows[i];
    if (isBlank(cells)) continue;
    const rowNumber = i + 1;
    const fail = (message: string) => out.errors.push({ sheet: sheet.name, rowNumber, message });

    const date = parseDateCell(cells[col("date")]);
    if ("error" in date) {
      fail(date.error);
      continue;
    }
    const kind = kindOf(cellText(cells[col("type")]));
    if (!kind) {
      fail(`The type "${cellText(cells[col("type")])}" must be Income or Expense`);
      continue;
    }
    let amount = cells[col("amount")];
    if (signed && typeof amount === "number") amount = Math.abs(amount);
    const money = parseAmountMinor(amount);
    if ("error" in money) {
      fail(money.error);
      continue;
    }
    if (kind === "adjustment") {
      out.warnings.push({ sheet: sheet.name, rowNumber, message: "Balance adjustments aren't imported; they're recreated from the balance checks" });
      continue;
    }

    let sourceAccount: string | null = null;
    let targetAccount: string | null = null;
    if (accountCol !== undefined) {
      const account = cellText(cells[accountCol]);
      if (kind === "transfer") {
        const [from, to] = account.split(/\s*[→>]\s*/);
        if (!from || !to) {
          fail('A transfer needs an account like "Bank → Cash"');
          continue;
        }
        sourceAccount = from;
        targetAccount = to;
      } else if (account !== "") {
        sourceAccount = account;
      }
    } else if (kind === "transfer") {
      fail("Transfers need an Account column");
      continue;
    }

    const subcategory = cellText(cells[col("subcategory")]);
    const row: SourceRow = {
      sheet: sheet.name,
      rowNumber,
      date: date.date,
      time: null,
      kind,
      sourceCategory: cellText(cells[col("category")]),
      sourceSubcategory: subcategory === "" ? null : subcategory,
      description: cellText(cells[col("description")]),
      amountMinor: money.minor,
      sourceAccount,
      targetAccount,
    };
    if (month && row.date.slice(0, 7) !== month) {
      out.warnings.push({ sheet: sheet.name, rowNumber, message: `The date ${row.date} is outside the ${sheet.name} sheet's month` });
    }
    out.rows.push(row);
  }
}

// Month | Total Income | Total Expense | Net → one SummaryRow per month.
function parseSummary(sheet: WorksheetData): SummaryRow[] {
  const rows: SummaryRow[] = [];
  for (const cells of sheet.rows.slice(1)) {
    const label = cellText(cells[0]);
    const income = cells[1];
    const expense = cells[2];
    if (label === "" || typeof income !== "number" || typeof expense !== "number") continue;
    rows.push({ label, incomeMinor: toMinor(Math.round(income * 100)), expenseMinor: toMinor(Math.round(expense * 100)) });
  }
  return rows;
}

export function parseMonthlySheets(workbook: WorkbookData): ParsedSource {
  const out: ParsedSource = { format: "monthly_sheets", sheets: [], rows: [], errors: [], warnings: [], summary: [] };
  for (const sheet of workbook.sheets) {
    if (SUMMARY_SHEET.test(sheet.name.trim())) {
      out.sheets.push({ name: sheet.name, rowCount: 0, isData: false });
      out.summary = parseSummary(sheet);
      continue;
    }
    const before = out.rows.length + out.errors.length;
    parseSheet(sheet, out);
    out.sheets.push({ name: sheet.name, rowCount: out.rows.length + out.errors.length - before, isData: findHeader(sheet, MONTHLY_REQUIRED) !== null });
  }
  return out;
}

