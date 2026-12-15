import { describe, expect, it } from "vitest";

import {
  createFinanceUndoToken,
  FINANCE_UNDO_TTL_MS,
  verifyFinanceUndoToken,
  type DeletedTransaction,
} from "@/lib/finance/undo-token";

const SECRET = "test-secret";
const row = (id: string, extra: Partial<DeletedTransaction> = {}): DeletedTransaction => ({
  id,
  kind: "expense",
  accountId: "acc1",
  toAccountId: null,
  categoryId: "cat1",
  subcategoryId: null,
  amountMinor: 18_000,
  occurredOn: "2026-12-10",
  occurredAt: null,
  description: "Snacks",
  recurringRuleId: null,
  importBatchId: null,
  importFingerprint: null,
  createdAt: "2026-12-10T08:00:00.000Z",
  occurrenceId: null,
  ...extra,
});

describe("finance undo token", () => {
  const now = 1_000_000;
  const token = createFinanceUndoToken({ userId: "u1", rows: [row("t1"), row("t2")] }, SECRET, now);

  it("round-trips the rows for their owner", () => {
    const payload = verifyFinanceUndoToken(token, "u1", SECRET, now + 1000);
    expect(payload?.rows.map((r) => r.id)).toEqual(["t1", "t2"]);
    expect(payload?.rows[0]).toMatchObject({ amountMinor: 18_000, description: "Snacks" });
  });

  it("expires after two minutes", () => {
    expect(verifyFinanceUndoToken(token, "u1", SECRET, now + FINANCE_UNDO_TTL_MS)).not.toBeNull();
    expect(verifyFinanceUndoToken(token, "u1", SECRET, now + FINANCE_UNDO_TTL_MS + 1)).toBeNull();
  });

  it("belongs to one user", () => {
    expect(verifyFinanceUndoToken(token, "u2", SECRET, now)).toBeNull();
  });

  it("rejects a wrong secret and a tampered body", () => {
    expect(verifyFinanceUndoToken(token, "u1", "other", now)).toBeNull();
    const [body, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), userId: "u1", rows: [row("t1", { amountMinor: 1 })] })).toString("base64url");
    expect(verifyFinanceUndoToken(`${forged}.${signature}`, "u1", SECRET, now)).toBeNull();
  });

  it("rejects malformed input", () => {
    for (const bad of [undefined, null, 42, "", "abc", "a.b.c", `${token}.x`, "x".repeat(200_001)]) {
      expect(verifyFinanceUndoToken(bad, "u1", SECRET, now)).toBeNull();
    }
  });

  it("rejects a validly signed payload with a bad shape", () => {
    const empty = createFinanceUndoToken({ userId: "u1", rows: [] }, SECRET, now);
    expect(verifyFinanceUndoToken(empty, "u1", SECRET, now)).toBeNull();
    const bad = createFinanceUndoToken({ userId: "u1", rows: [row("t1", { kind: "gift" as never })] }, SECRET, now);
    expect(verifyFinanceUndoToken(bad, "u1", SECRET, now)).toBeNull();
    const tooMany = createFinanceUndoToken(
      { userId: "u1", rows: Array.from({ length: 201 }, (_, i) => row(`t${i}`)) },
      SECRET,
      now,
    );
    expect(verifyFinanceUndoToken(tooMany, "u1", SECRET, now)).toBeNull();
  });

  it("holds 200 rows within the size cap", () => {
    const big = createFinanceUndoToken(
      { userId: "u1", rows: Array.from({ length: 200 }, (_, i) => row(`cmqxk3d9a0000abcdefghijk${i}`, { description: "x".repeat(200) })) },
      SECRET,
      now,
    );
    expect(verifyFinanceUndoToken(big, "u1", SECRET, now)?.rows).toHaveLength(200);
  });
});
