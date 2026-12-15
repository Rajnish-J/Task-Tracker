// The pure side of the finance export (spec 11 FT-SET-05 / FT-SET-06): row
// shapes, CSV, sheet names, file names and query parameters. No database and
// no xlsx library, so it can be tested on its own.

import { TRANSACTION_KIND_LABELS, type TransactionKind } from "@/lib/finance/constants";
import { compareMonths, currentMonth, isMonthKey, monthName, monthYear, type MonthKey } from "@/lib/finance/month";

export type ExportRow = {
  // YYYY-MM-DD.
  date: string;
  kind: TransactionKind;
  account: string;
  // Transfers only.
  toAccount: string | null;
  category: string | null;
  subcategory: string | null;
  description: string | null;
  // Always as stored: positive for income, expense and transfer, signed for an adjustment.
  amountMinor: number;
};

// Negative for expense and transfer-out, positive for income, as stored for an
// adjustment. What the CSV and the flat sheet carry.
export function signedAmountMinor(row: Pick<ExportRow, "kind" | "amountMinor">): number {
  return row.kind === "expense" || row.kind === "transfer" ? -row.amountMinor : row.amountMinor;
}

export function typeLabel(kind: TransactionKind): string {
  return TRANSACTION_KIND_LABELS[kind];
}

// "Bank → Cash" for a transfer, the account's name otherwise.
export function accountLabel(row: Pick<ExportRow, "kind" | "account" | "toAccount">): string {
  return row.kind === "transfer" && row.toAccount ? `${row.account} → ${row.toAccount}` : row.account;
}

// Integer paise as decimal rupees: 123456 → "1234.56", -50 → "-0.50".
export function minorToDecimal(minor: number): string {
  const abs = Math.abs(minor);
  const rupees = Math.trunc(abs / 100);
  const paise = String(abs % 100).padStart(2, "0");
  return `${minor < 0 ? "-" : ""}${rupees}.${paise}`;
}

// ---------------------------------------------------------------------------
// Workbook names
// ---------------------------------------------------------------------------

export const SHEET_NAME_MAX = 31;
// Excel refuses these characters in a sheet name.
const SHEET_FORBIDDEN = /[\\/?*[\]:]/g;

// "2026-11" → "Nov 2026". Names stay ≤ 31 characters, avoid Excel's forbidden
// characters and are unique within `used` (which the call adds to).
export function monthSheetName(month: MonthKey, used: Set<string>): string {
  const { year, month: monthNumber } = monthYear(month);
  return uniqueSheetName(`${monthName(monthNumber).slice(0, 3)} ${year}`, used);
}

export function uniqueSheetName(wanted: string, used: Set<string>): string {
  const base = wanted.replace(SHEET_FORBIDDEN, " ").trim().slice(0, SHEET_NAME_MAX) || "Sheet";
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    name = `${base.slice(0, SHEET_NAME_MAX - suffix.length)}${suffix}`;
  }
  used.add(name.toLowerCase());
  return name;
}

// ---------------------------------------------------------------------------
// Request parameters
// ---------------------------------------------------------------------------

export type ExportFormat = "xlsx" | "csv";

export type ExportRequest = {
  format: ExportFormat;
  from: MonthKey;
  to: MonthKey;
  // Account ids as asked; the route checks they are the user's.
  accountIds: string[];
};

export type ExportRequestResult = { ok: true; value: ExportRequest } | { ok: false; error: string };

// ?format=xlsx|csv &from=YYYY-MM &to=YYYY-MM &account=<id> (repeatable).
// Missing from = the start of history, missing to = this month; a `to` in the
// future is held at this month.
export function parseExportRequest(
  params: URLSearchParams,
  bounds: { today: string; start: MonthKey | null },
): ExportRequestResult {
  const rawFormat = params.get("format") ?? "xlsx";
  if (rawFormat !== "xlsx" && rawFormat !== "csv") return { ok: false, error: "Choose xlsx or csv as the format." };

  const now = currentMonth(bounds.today);
  const rawFrom = params.get("from");
  const rawTo = params.get("to");
  if (rawFrom !== null && !isMonthKey(rawFrom)) return { ok: false, error: "The start month should look like 2026-11." };
  if (rawTo !== null && !isMonthKey(rawTo)) return { ok: false, error: "The end month should look like 2026-11." };

  let to = rawTo ?? now;
  if (compareMonths(to, now) > 0) to = now;
  const from = rawFrom ?? bounds.start ?? to;
  if (compareMonths(from, to) > 0) return { ok: false, error: "The start month is after the end month." };

  const accountIds = [...new Set(params.getAll("account").map((id) => id.trim()).filter(Boolean))];
  return { ok: true, value: { format: rawFormat, from, to, accountIds } };
}

// finance-2026-11.xlsx for one month, finance-2024-08-to-2026-11.csv for a range.
export function exportFileName({ format, from, to }: Pick<ExportRequest, "format" | "from" | "to">): string {
  return `finance-${from === to ? from : `${from}-to-${to}`}.${format}`;
}
