import { createHmac, timingSafeEqual } from "node:crypto";

import { TRANSACTION_KIND_VALUES, type TransactionKind } from "@/lib/finance/constants";

// Signed "undo" token for deleted transactions (spec 5 FT-TXN-06), the same
// design as lib/health/undo-token.ts: deleting rows returns their exact
// contents sealed with an HMAC, undo sends the token back and the server
// re-inserts those rows with their original ids. The signature means the
// browser can hold the rows without being able to change one value. Tokens
// are bound to one user and expire after two minutes.
//
// The secret comes from lib/health/undo-token.ts `undoSecret()` (the caller
// passes it in, so this file stays free of process.env and easy to test).

export const FINANCE_UNDO_TTL_MS = 2 * 60 * 1000;

// Up to 200 rows of ~450 bytes each, base64url-encoded.
const MAX_TOKEN_LENGTH = 200_000;
const MAX_ROWS = 200;

export type DeletedTransaction = {
  id: string;
  kind: TransactionKind;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  // Signed for adjustments, > 0 otherwise.
  amountMinor: number;
  occurredOn: string;
  // ISO timestamps, or null.
  occurredAt: string | null;
  description: string | null;
  recurringRuleId: string | null;
  importBatchId: string | null;
  importFingerprint: string | null;
  createdAt: string;
  // The recurring occurrence that pointed at this row. Deleting marks it
  // skipped, undo marks it posted again.
  occurrenceId: string | null;
};

export type FinanceUndoPayload = {
  v: 1;
  kind: "transactions";
  userId: string;
  expiresAt: number;
  rows: DeletedTransaction[];
};

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

const nullableString = (value: unknown) => value === null || typeof value === "string";

function isDeletedTransaction(value: unknown): value is DeletedTransaction {
  if (typeof value !== "object" || value === null) return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    (TRANSACTION_KIND_VALUES as readonly unknown[]).includes(row.kind) &&
    typeof row.accountId === "string" &&
    nullableString(row.toAccountId) &&
    nullableString(row.categoryId) &&
    nullableString(row.subcategoryId) &&
    typeof row.amountMinor === "number" &&
    Number.isSafeInteger(row.amountMinor) &&
    typeof row.occurredOn === "string" &&
    nullableString(row.occurredAt) &&
    nullableString(row.description) &&
    nullableString(row.recurringRuleId) &&
    nullableString(row.importBatchId) &&
    nullableString(row.importFingerprint) &&
    typeof row.createdAt === "string" &&
    nullableString(row.occurrenceId)
  );
}

export function createFinanceUndoToken(
  input: { userId: string; rows: DeletedTransaction[] },
  secret: string,
  now: number = Date.now(),
): string {
  const payload: FinanceUndoPayload = {
    v: 1,
    kind: "transactions",
    expiresAt: now + FINANCE_UNDO_TTL_MS,
    ...input,
  };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

// The payload, or null when the token is malformed, tampered with, expired or
// belongs to someone else.
export function verifyFinanceUndoToken(
  token: unknown,
  userId: string,
  secret: string,
  now: number = Date.now(),
): FinanceUndoPayload | null {
  if (typeof token !== "string" || token.length > MAX_TOKEN_LENGTH) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof payload !== "object" || payload === null) return null;
  const candidate = payload as Record<string, unknown>;
  if (candidate.v !== 1 || candidate.kind !== "transactions" || candidate.userId !== userId) return null;
  if (typeof candidate.expiresAt !== "number" || candidate.expiresAt < now) return null;
  const { rows } = candidate;
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAX_ROWS || !rows.every(isDeletedTransaction)) {
    return null;
  }
  return candidate as unknown as FinanceUndoPayload;
}
