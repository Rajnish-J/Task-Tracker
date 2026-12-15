// A thin wrapper over exceljs (spec 12 FT-IMPORT-01), so the adapters work on
// plain rows of primitive cells and never see a library type. Server only:
// exceljs must not reach the client bundle.

import ExcelJS from "exceljs";

import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { ImportError } from "@/lib/finance/import/errors";

// A date cell is a Date whose UTC fields hold the wall-clock value the sheet
// shows (exceljs reads an Excel serial as a UTC instant, with no zone shift).
export type Cell = string | number | Date | null;

export type WorksheetData = {
  name: string;
  // rows[0] is sheet row 1, so the index plus one is the row number in Excel.
  // Empty rows are empty arrays; trailing empty cells are dropped.
  rows: Cell[][];
};

export type WorkbookData = { sheets: WorksheetData[] };

const ZIP_MAGIC = [0x50, 0x4b, 0x03, 0x04];
// An encrypted .xlsx is an OLE compound file, not a zip.
const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0];

function startsWith(bytes: Uint8Array, magic: readonly number[]): boolean {
  return magic.every((byte, i) => bytes[i] === byte);
}

function cellValue(value: ExcelJS.CellValue): Cell {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value;
  if (typeof value === "string") return value;
  if (typeof value === "number") return value;
  if (typeof value === "boolean") return value ? 1 : 0;
  if (typeof value === "object") {
    // Rich text, formula (cached result), hyperlink, error.
    if ("richText" in value) return value.richText.map((part) => part.text).join("");
    if ("formula" in value || "sharedFormula" in value) {
      const result = (value as { result?: ExcelJS.CellValue }).result;
      return result === undefined ? null : cellValue(result);
    }
    if ("hyperlink" in value) return typeof value.text === "string" ? value.text : cellValue(value.text as ExcelJS.CellValue);
    if ("error" in value) return null;
  }
  return null;
}

function trimEnd(row: Cell[]): Cell[] {
  let end = row.length;
  while (end > 0 && (row[end - 1] === null || row[end - 1] === "")) end -= 1;
  return row.slice(0, end);
}

export async function readWorkbook(buffer: ArrayBuffer): Promise<WorkbookData> {
  if (buffer.byteLength > FINANCE_LIMITS.importMaxBytes) {
    throw new ImportError("too_large", `The file is larger than ${FINANCE_LIMITS.importMaxBytes / (1024 * 1024)} MB.`);
  }
  const bytes = new Uint8Array(buffer);
  if (startsWith(bytes, OLE_MAGIC)) {
    throw new ImportError("encrypted", "This file is password-protected. Remove the password and upload it again.");
  }
  if (!startsWith(bytes, ZIP_MAGIC)) {
    throw new ImportError("not_xlsx", "Upload an Excel workbook (.xlsx). CSV and older .xls files aren't supported.");
  }

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new ImportError("corrupt", "This file couldn't be read. It may be damaged. Re-export it and try again.");
  }

  if (workbook.worksheets.length > FINANCE_LIMITS.importMaxSheets) {
    throw new ImportError("too_many_sheets", `The workbook has more than ${FINANCE_LIMITS.importMaxSheets} sheets.`);
  }
  const totalRows = workbook.worksheets.reduce((sum, sheet) => sum + sheet.actualRowCount, 0);
  if (totalRows > FINANCE_LIMITS.importMaxRows) {
    throw new ImportError(
      "too_many_rows",
      `The workbook has more than ${FINANCE_LIMITS.importMaxRows.toLocaleString("en-IN")} rows.`,
    );
  }

  const sheets = workbook.worksheets.map((sheet): WorksheetData => {
    const rows: Cell[][] = [];
    for (let r = 1; r <= sheet.rowCount; r += 1) {
      const row = sheet.getRow(r);
      const cells: Cell[] = [];
      for (let c = 1; c <= row.cellCount; c += 1) cells.push(cellValue(row.getCell(c).value));
      rows.push(trimEnd(cells));
    }
    return { name: sheet.name, rows };
  });
  return { sheets };
}
