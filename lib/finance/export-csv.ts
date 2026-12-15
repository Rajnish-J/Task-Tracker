// CSV export (spec 11 FT-SET-06): the flat table of transactions. Pure: no
// database, so it can be tested on its own.

import { minorToDecimal, signedAmountMinor, type ExportRow } from "@/lib/finance/export-format";

export const CSV_HEADER = [
  "date",
  "kind",
  "account",
  "to_account",
  "category",
  "subcategory",
  "description",
  "amount",
] as const;

// One text cell, RFC 4180 quoted. A cell that starts with = + - @ (or a tab or
// carriage return) is prefixed with ' so a spreadsheet doesn't run it.
export function csvText(value: string | null): string {
  if (value === null || value === "") return "";
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function csvRow(row: ExportRow): string {
  return [
    row.date,
    row.kind,
    csvText(row.account),
    csvText(row.toAccount),
    csvText(row.category),
    csvText(row.subcategory),
    csvText(row.description),
    minorToDecimal(signedAmountMinor(row)),
  ].join(",");
}

// UTF-8 with a BOM, so Excel reads emoji and ₹ correctly, and CRLF lines.
export function buildCsv(rows: readonly ExportRow[]): string {
  return `\uFEFF${[CSV_HEADER.join(","), ...rows.map(csvRow)].join("\r\n")}\r\n`;
}
