// Duplicate and re-import detection (spec 12 FT-IMPORT-06). Importing
// overlapping files, or the same file twice, must never double-count.
//
// - Already imported: the row's fingerprint is stored on a transaction of this
//   user. Always skipped.
// - Possible duplicate: no fingerprint match, but an existing transaction has
//   the same account, kind and amount within one day. Excluded by default; the
//   user can include it.
// - Two identical rows inside one file are legitimate (two ₹50 snacks). They
//   get different fingerprints (the occurrence index) and are never flagged
//   against each other.
// Server only (node:crypto), but pure: the caller loads the existing rows.

import { createHash } from "node:crypto";

import type { TransactionKind } from "@/lib/finance/constants";
import { normalizeFinanceName } from "@/lib/finance/text";

export type FingerprintInput = {
  date: string;
  kind: TransactionKind;
  amountMinor: number;
  // The MAPPED accounts, so mapping "Accounts" → Bank on both runs matches.
  accountId: string;
  toAccountId: string | null;
  description: string;
};

export const normalizedDescription = (description: string): string => normalizeFinanceName(description);

function fingerprintOf(input: FingerprintInput, occurrence: number): string {
  return createHash("sha256")
    .update(
      [
        input.date,
        input.kind,
        input.amountMinor,
        input.accountId,
        input.toAccountId ?? "",
        normalizedDescription(input.description),
        occurrence,
      ].join("|"),
    )
    .digest("hex");
}

// One fingerprint per row, in order. `n` is the row's occurrence index among
// rows identical in every other field.
export function assignFingerprints(rows: readonly FingerprintInput[]): string[] {
  const seen = new Map<string, number>();
  return rows.map((row) => {
    const base = fingerprintOf(row, 0);
    const occurrence = seen.get(base) ?? 0;
    seen.set(base, occurrence + 1);
    return occurrence === 0 ? base : fingerprintOf(row, occurrence);
  });
}

export type ExistingTxn = {
  id: string;
  date: string;
  kind: TransactionKind;
  amountMinor: number;
  accountId: string;
  description: string;
};

export type DuplicateStatus =
  | { status: "new" }
  | { status: "already_imported" }
  | { status: "possible_duplicate"; match: ExistingTxn };

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (isoDate: string): number => Math.round(Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS);

export function classifyDuplicates(input: {
  rows: readonly FingerprintInput[];
  fingerprints: readonly string[];
  // Fingerprints already stored on this user's transactions.
  knownFingerprints: ReadonlySet<string>;
  existing: readonly ExistingTxn[];
}): DuplicateStatus[] {
  // Existing rows by account|kind|amount, so each lookup is a short list.
  const buckets = new Map<string, ExistingTxn[]>();
  for (const txn of input.existing) {
    const key = `${txn.accountId}|${txn.kind}|${txn.amountMinor}`;
    const list = buckets.get(key);
    if (list) list.push(txn);
    else buckets.set(key, [txn]);
  }

  return input.rows.map((row, i): DuplicateStatus => {
    if (input.knownFingerprints.has(input.fingerprints[i])) return { status: "already_imported" };
    const candidates = buckets.get(`${row.accountId}|${row.kind}|${row.amountMinor}`);
    if (candidates) {
      const day = dayNumber(row.date);
      const match = candidates.find((txn) => Math.abs(dayNumber(txn.date) - day) <= 1);
      if (match) return { status: "possible_duplicate", match };
    }
    return { status: "new" };
  });
}
