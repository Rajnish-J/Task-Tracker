import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Two-user isolation against a real database (spec 13 FT-VALID-03/05).
// Skipped unless TEST_DATABASE_URL points at a scratch Neon database with the
// finance schema applied. It creates two throwaway users, writes as one and
// attacks as the other, then deletes both. The cascade from deleting a user is
// checked last. Never point it at production.
//
//   TEST_DATABASE_URL=postgres://… npm test

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DATABASE_URL)("finance ownership isolation (database)", () => {
  const suffix = Math.random().toString(36).slice(2, 10);
  const userA = `fin-it-a-${suffix}`;
  const userB = `fin-it-b-${suffix}`;

  // Loaded after DATABASE_URL is swapped, so lib/db connects to the test DB.
  let m: typeof import("@/lib/finance/mutations");
  let errors: typeof import("@/lib/finance/errors");
  let exporter: typeof import("@/lib/finance/export");
  let ledger: typeof import("@/lib/finance/ledger-queries");
  let db: typeof import("@/lib/db").db;
  let schema: typeof import("@/lib/db/schema");
  let financeSchema: typeof import("@/lib/db/finance-schema");
  let drizzle: typeof import("drizzle-orm");

  const ids = { account: "", other: "", category: "", transaction: "" };
  const day = "2026-06-10";

  async function rowsOf(userId: string): Promise<number> {
    const { eq } = drizzle;
    const tables = [
      financeSchema.financeAccounts,
      financeSchema.financeCategories,
      financeSchema.financeTransactions,
    ] as const;
    let total = 0;
    for (const table of tables) total += await db.$count(table, eq(table.userId, userId));
    return total;
  }

  async function expectNotFound(promise: Promise<unknown>) {
    const error = await promise.then(
      () => null,
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(errors.FinanceValidationError);
    expect((error as InstanceType<typeof errors.FinanceValidationError>).code).toBe("not_found");
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    ({ db } = await import("@/lib/db"));
    schema = await import("@/lib/db/schema");
    financeSchema = await import("@/lib/db/finance-schema");
    drizzle = await import("drizzle-orm");
    m = await import("@/lib/finance/mutations");
    errors = await import("@/lib/finance/errors");
    exporter = await import("@/lib/finance/export");
    ledger = await import("@/lib/finance/ledger-queries");

    await db.insert(schema.user).values([
      { id: userA, name: "Finance isolation A", email: `${userA}@example.invalid` },
      { id: userB, name: "Finance isolation B", email: `${userB}@example.invalid` },
    ]);

    // User A: two accounts, an expense category and one expense.
    const base = { icon: null, color: null, openingBalanceMinor: 0, openingDate: null };
    ids.account = (await m.createAccountCore(userA, { ...base, name: "Isolation bank", type: "bank" })).id;
    ids.other = (await m.createAccountCore(userA, { ...base, name: "Isolation cash", type: "cash" })).id;
    const [category] = await db
      .insert(financeSchema.financeCategories)
      .values({ userId: userA, kind: "expense", name: "Isolation food", nameNormalized: "isolation food" })
      .returning({ id: financeSchema.financeCategories.id });
    ids.category = category.id;
    ids.transaction = (
      await m.createTransactionCore(userA, {
        kind: "expense",
        amountMinor: 25000,
        occurredOn: day,
        accountId: ids.account,
        categoryId: ids.category,
      })
    ).id;
  }, 60_000);

  afterAll(async () => {
    if (!db) return;
    const { inArray } = drizzle;
    await db.delete(schema.user).where(inArray(schema.user.id, [userA, userB]));
  }, 30_000);

  it("gives user B nothing when reading", async () => {
    expect(await ledger.getLedgerAccounts(db, userB)).toEqual([]);
    expect(await exporter.getExportRows(db, userB, { from: "2026-01", to: "2026-12" })).toEqual([]);
    expect((await ledger.getLedgerAccounts(db, userA)).length).toBe(2);
    expect(await exporter.getExportRows(db, userA, { from: "2026-01", to: "2026-12" })).toHaveLength(1);
  });

  it("refuses user B's edits and deletes of A's rows as not_found", async () => {
    const before = await rowsOf(userA);
    await expectNotFound(m.deleteTransactionsCore(userB, [ids.transaction]));
    await expectNotFound(
      m.updateTransactionCore(userB, {
        id: ids.transaction,
        kind: "expense",
        amountMinor: 1,
        occurredOn: day,
        accountId: ids.account,
        categoryId: ids.category,
      }),
    );
    await expectNotFound(m.archiveAccountCore(userB, ids.account));
    await expectNotFound(m.deleteAccountCore(userB, ids.account));
    expect(await rowsOf(userA)).toBe(before);
  });

  it("stores, keeps, moves and clears a transaction's time", async () => {
    const { eq } = drizzle;
    const row = { kind: "expense", amountMinor: 100, accountId: ids.account, categoryId: ids.category } as const;
    const { id } = await m.createTransactionCore(userA, { ...row, occurredOn: day, occurredTime: "16:35" });
    const storedAt = async () => {
      const [found] = await db
        .select({ at: financeSchema.financeTransactions.occurredAt })
        .from(financeSchema.financeTransactions)
        .where(eq(financeSchema.financeTransactions.id, id));
      return found.at?.toISOString() ?? null;
    };
    expect(await storedAt()).toBe(`${day}T16:35:00.000Z`);
    expect((await m.updateTransactionCore(userA, { ...row, id, occurredOn: day })).changed).toBe(false);
    await m.updateTransactionCore(userA, { ...row, id, occurredOn: "2026-06-11" });
    expect(await storedAt()).toBe("2026-06-11T16:35:00.000Z");
    await m.updateTransactionCore(userA, { ...row, id, occurredOn: "2026-06-11", occurredTime: "" });
    expect(await storedAt()).toBeNull();
    await m.deleteTransactionsCore(userA, [id]);
  });

  it("won't let user B post to A's account or category", async () => {
    await expectNotFound(
      m.createTransactionCore(userB, {
        kind: "expense",
        amountMinor: 100,
        occurredOn: day,
        accountId: ids.account,
        categoryId: ids.category,
      }),
    );
    await expectNotFound(
      m.createTransactionCore(userB, {
        kind: "transfer",
        amountMinor: 100,
        occurredOn: day,
        accountId: ids.account,
        toAccountId: ids.other,
      }),
    );
    expect(await rowsOf(userB)).toBe(0);
  });

  it("won't let user B set a budget on A's category", async () => {
    await expectNotFound(
      m.setBudgetCore(userB, { categoryId: ids.category, scope: "default", month: null, amountMinor: 100000 }),
    );
  });

  it("deletes every finance row when the user is deleted", async () => {
    const { eq } = drizzle;
    expect(await rowsOf(userA)).toBeGreaterThan(0);
    await db.delete(schema.user).where(eq(schema.user.id, userA));
    expect(await rowsOf(userA)).toBe(0);
  });
});
