// Shared shapes for the Excel importer (spec 12). Adapters produce SourceRow;
// everything after that works on the same row whatever the file's format.

import type { ImportFormat } from "@/lib/finance/constants";

export type SourceKind = "income" | "expense" | "transfer";

export type SourceRow = {
  sheet: string;
  // The Excel row number: the key of the row's include toggle, `sheet!row`.
  rowNumber: number;
  // Local calendar date, YYYY-MM-DD.
  date: string;
  // Wall-clock time HH:MM:SS when the file has one (Money Manager), else null.
  time: string | null;
  kind: SourceKind;
  sourceCategory: string;
  sourceSubcategory: string | null;
  description: string;
  amountMinor: number;
  sourceAccount: string | null;
  // Transfers only: the account the money went to.
  targetAccount: string | null;
};

export type RowIssue = { sheet: string; rowNumber: number; message: string };

// The income and spend a file's own Summary sheet reports for a month, kept
// for the cross-check in Review (FT-IMPORT-09).
export type SummaryRow = { label: string; incomeMinor: number; expenseMinor: number };

export type SheetInfo = {
  name: string;
  rowCount: number;
  // False for a sheet that isn't data (the Summary sheet).
  isData: boolean;
};

export type ParsedSource = {
  format: ImportFormat;
  sheets: SheetInfo[];
  rows: SourceRow[];
  errors: RowIssue[];
  warnings: RowIssue[];
  summary: SummaryRow[];
};

export const sourceRowKey = (row: Pick<SourceRow, "sheet" | "rowNumber">): string => `${row.sheet}!${row.rowNumber}`;
