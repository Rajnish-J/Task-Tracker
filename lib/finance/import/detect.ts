// Format detection (spec 12 FT-IMPORT-02): which adapter reads this workbook.

import type { ImportFormat } from "@/lib/finance/constants";
import { headerIndex } from "@/lib/finance/import/cells";
import { ImportError } from "@/lib/finance/import/errors";
import type { WorkbookData, WorksheetData } from "@/lib/finance/import/xlsx";

// The header is normally row 1; allow a few title rows above it.
const HEADER_SEARCH_ROWS = 5;

export const MONTHLY_REQUIRED = ["date", "type", "category", "subcategory", "description", "amount"] as const;
export const MONEY_MANAGER_REQUIRED = ["date", "account", "category", "incomeexpense", "amount"] as const;

export type HeaderMatch = { rowIndex: number; columns: Map<string, number> };

// The first row (within the search window) that has every required column.
export function findHeader(sheet: WorksheetData, required: readonly string[]): HeaderMatch | null {
  const limit = Math.min(sheet.rows.length, HEADER_SEARCH_ROWS);
  for (let rowIndex = 0; rowIndex < limit; rowIndex += 1) {
    const columns = headerIndex(sheet.rows[rowIndex]);
    if (required.every((name) => columns.has(name))) return { rowIndex, columns };
  }
  return null;
}

export function detectFormat(workbook: WorkbookData): ImportFormat {
  // Money Manager first: its header has Date, Account, Category and Amount, but
  // only the monthly layout has "Type" and "Sub Category" as separate columns.
  if (workbook.sheets.some((sheet) => findHeader(sheet, MONEY_MANAGER_REQUIRED))) return "money_manager";
  if (workbook.sheets.some((sheet) => findHeader(sheet, MONTHLY_REQUIRED))) return "monthly_sheets";

  const found = workbook.sheets
    .slice(0, 3)
    .map((sheet) => {
      const header = sheet.rows.find((row) => row.length > 0) ?? [];
      return `${sheet.name}: ${header.filter((cell) => cell !== null).join(", ") || "(empty)"}`;
    })
    .join("; ");
  throw new ImportError(
    "unsupported_format",
    `This workbook isn't a supported format. Expected columns "Date, Type, Category, Sub Category, Description, Amount" or a Money Manager export. Found ${found}.`,
  );
}
