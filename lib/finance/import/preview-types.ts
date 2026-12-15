// What the server returns to the wizard (spec 12). Client-safe: plain data.

import type { ImportFormat } from "@/lib/finance/constants";
import type { CheckpointOutcome } from "@/lib/finance/import/checkpoints";
import type { ImportDecisions } from "@/lib/finance/import/decisions";
import type { AccountRef, CategoryRef, MappingKeyUsage, MappingOrigin } from "@/lib/finance/import/mapping";
import type { MonthTotals, PlanCounts, RowStatus } from "@/lib/finance/import/plan";
import type { RowIssue, SheetInfo } from "@/lib/finance/import/types";
import type { MappingChoice } from "@/lib/finance/import/mapping";

export type PreviewRow = {
  key: string;
  sheet: string;
  rowNumber: number;
  date: string;
  kind: "income" | "expense" | "transfer";
  category: string;
  subcategory: string | null;
  description: string;
  amountMinor: number;
  account: string;
  toAccount: string | null;
  status: RowStatus;
  included: boolean;
  message: string | null;
  // A possible duplicate: the existing transaction it resembles.
  match: { date: string; description: string; amountMinor: number } | null;
  checkpoint: {
    outcome: CheckpointOutcome;
    recordedMinor: number;
    computedMinor: number | null;
    differenceMinor: number;
  } | null;
};

export type MonthCheck = MonthTotals & {
  // The file's own Summary sheet for the month (null when it has none) and the
  // file's rows for the month, checkpoints included, which should equal it.
  summaryIncomeMinor: number | null;
  summaryExpenseMinor: number | null;
  sourceIncomeMinor: number;
  sourceExpenseMinor: number;
  matchesSummary: boolean | null;
};

export type CategoryMappingView = {
  usage: MappingKeyUsage;
  origin: MappingOrigin;
  choice: MappingChoice | null;
};

export type AccountMappingView = {
  source: string;
  count: number;
  target: string | null;
  origin: "name" | "alias" | "unmapped";
};

export type ImportPreview = {
  fileName: string;
  // sha256 of the uploaded bytes. Commit re-parses and refuses if it differs.
  fileHash: string;
  format: ImportFormat;
  sheets: SheetInfo[];
  hasSummary: boolean;
  dateRange: { min: string; max: string } | null;
  // The decisions as the server resolved them (defaults filled in).
  decisions: ImportDecisions;
  categories: CategoryRef[];
  accountOptions: AccountRef[];
  categoryMappings: CategoryMappingView[];
  accountMappings: AccountMappingView[];
  rows: PreviewRow[];
  counts: PlanCounts;
  months: MonthCheck[];
  blockers: string[];
  errors: RowIssue[];
  warnings: RowIssue[];
};

export type ImportResult = {
  batchId: string;
  fileName: string;
  inserted: number;
  adjustments: number;
  openings: number;
  matches: number;
  duplicates: number;
  errors: number;
  createdAccounts: number;
};
