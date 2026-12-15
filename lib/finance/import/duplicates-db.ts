// What the database already holds, for duplicate detection (spec 12
// FT-IMPORT-06). Server only.

import { and, between, eq, inArray, isNotNull, sql } from "drizzle-orm";

import { financeTransactions as t } from "@/lib/db/finance-schema";
import type { TransactionKind } from "@/lib/finance/constants";
import type { ExistingTxn } from "@/lib/finance/import/duplicates";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";

const CHUNK = 1000;

// Which of these fingerprints this user already has stored.
export async function loadKnownFingerprints(
  executor: LedgerExecutor,
  userId: string,
  fingerprints: readonly string[],
): Promise<Set<string>> {
  const known = new Set<string>();
  for (let i = 0; i < fingerprints.length; i += CHUNK) {
    const rows = await executor
      .select({ fingerprint: t.importFingerprint })
      .from(t)
      .where(and(eq(t.userId, userId), isNotNull(t.importFingerprint), inArray(t.importFingerprint, fingerprints.slice(i, i + CHUNK))));
    for (const row of rows) if (row.fingerprint) known.add(row.fingerprint);
  }
  return known;
}

// The user's transactions from one day before `from` to one day after `to`,
// the window a ±1 day match can fall in.
export async function loadExistingNear(
  executor: LedgerExecutor,
  userId: string,
  from: string,
  to: string,
): Promise<ExistingTxn[]> {
  const rows = await executor
    .select({
      id: t.id,
      date: t.occurredOn,
      kind: t.kind,
      amountMinor: t.amountMinor,
      accountId: t.accountId,
      description: t.description,
    })
    .from(t)
    .where(
      and(
        eq(t.userId, userId),
        between(t.occurredOn, sql`(${from}::date - 1)`, sql`(${to}::date + 1)`),
      ),
    );
  return rows.map((row) => ({
    ...row,
    kind: row.kind as TransactionKind,
    amountMinor: Number(row.amountMinor),
    description: row.description ?? "",
  }));
}
