import { describe, expect, it } from "vitest";

import {
  bulkUpdateTransactionsSchema,
  deleteTransactionsSchema,
  toFinanceFieldErrors,
  toTransactionInput,
  transactionSchema,
  updateTransactionSchema,
} from "@/lib/finance/schemas";

const TODAY = "2026-12-14";
const expense = { kind: "expense", amount: "180", occurredOn: "2026-12-10", accountId: "acc1", categoryId: "cat1" };

function errors(schema: { safeParse: (value: unknown) => unknown }, input: unknown) {
  const result = schema.safeParse(input) as { success: boolean; error?: Parameters<typeof toFinanceFieldErrors>[0] };
  return result.success ? null : toFinanceFieldErrors(result.error!);
}

describe("transactionSchema", () => {
  const schema = transactionSchema(TODAY);

  it("parses typed amounts into paise", () => {
    const parsed = schema.parse({ ...expense, amount: "₹1,00,000.50", description: "  Snacks  " });
    expect(toTransactionInput(parsed)).toMatchObject({ amountMinor: 10_000_050, description: "Snacks" });
  });

  it("treats blank optional fields as absent", () => {
    const parsed = schema.parse({ ...expense, subcategoryId: "", description: "" });
    expect(toTransactionInput(parsed)).toMatchObject({ subcategoryId: undefined, description: undefined });
  });

  it("rejects amounts that are zero, negative, malformed or above ₹1 crore", () => {
    for (const amount of ["0", "-5", "abc", "1.234", "", "10000001"]) {
      expect(errors(schema, { ...expense, amount })?.amount, amount).toBeTruthy();
    }
    expect(schema.safeParse({ ...expense, amount: "10000000" }).success).toBe(true);
  });

  it("rejects future dates and dates over ten years back", () => {
    expect(errors(schema, { ...expense, occurredOn: "2026-12-15" })?.occurredOn).toMatch(/future/);
    expect(errors(schema, { ...expense, occurredOn: "2016-12-13" })?.occurredOn).toMatch(/years back/);
    expect(errors(schema, { ...expense, occurredOn: "2026-02-30" })?.occurredOn).toMatch(/valid/);
    expect(schema.safeParse({ ...expense, occurredOn: "2016-12-14" }).success).toBe(true);
    expect(schema.safeParse({ ...expense, occurredOn: TODAY }).success).toBe(true);
  });

  it("takes an optional time, keeping a missing one distinct from a cleared one", () => {
    expect(schema.parse({ ...expense, occurredTime: "16:35" }).occurredTime).toBe("16:35");
    expect(schema.parse({ ...expense, occurredTime: "" }).occurredTime).toBe("");
    expect(schema.parse({ ...expense, occurredTime: null }).occurredTime).toBe("");
    expect(schema.parse(expense).occurredTime).toBeUndefined();
    for (const occurredTime of ["24:00", "9:5", "4:35 PM", 5]) {
      expect(errors(schema, { ...expense, occurredTime })?.occurredTime, String(occurredTime)).toMatch(/valid time/);
    }
  });

  it("rejects a time later than now, only on today", () => {
    for (const [timed, extra] of [
      [transactionSchema(TODAY, "10:00"), {}],
      [updateTransactionSchema(TODAY, "10:00"), { id: "txn1" }],
    ] as const) {
      const row = { ...expense, ...extra };
      expect(errors(timed, { ...row, occurredOn: TODAY, occurredTime: "10:01" })?.occurredTime).toMatch(/happened/);
      expect(errors(timed, { ...row, occurredOn: TODAY, occurredTime: "10:00" })).toBeNull();
      expect(errors(timed, { ...row, occurredTime: "23:59" })).toBeNull();
    }
  });

  it("limits the description to 200 characters", () => {
    expect(errors(schema, { ...expense, description: "x".repeat(201) })?.description).toBeTruthy();
    expect(schema.safeParse({ ...expense, description: "x".repeat(200) }).success).toBe(true);
  });

  it("needs a category for expenses and incomes, not for transfers", () => {
    expect(errors(schema, { ...expense, categoryId: undefined })?.categoryId).toBeTruthy();
    expect(errors(schema, { ...expense, kind: "income", categoryId: "" })?.categoryId).toBeTruthy();
    const transfer = { kind: "transfer", amount: "500", occurredOn: TODAY, accountId: "a", toAccountId: "b" };
    expect(schema.safeParse(transfer).success).toBe(true);
  });

  it("blocks a transfer to the same account", () => {
    const transfer = { kind: "transfer", amount: "500", occurredOn: TODAY, accountId: "a", toAccountId: "a" };
    expect(errors(schema, transfer)?.toAccountId).toMatch(/different/);
  });

  it("doesn't accept adjustments or unknown kinds", () => {
    expect(schema.safeParse({ ...expense, kind: "adjustment" }).success).toBe(false);
    expect(schema.safeParse({ ...expense, kind: "gift" }).success).toBe(false);
  });

  it("rejects ids that aren't cuid-shaped", () => {
    expect(errors(schema, { ...expense, accountId: "a b; drop" })?.accountId).toBeTruthy();
  });
});

describe("updateTransactionSchema", () => {
  const schema = updateTransactionSchema(TODAY);

  it("needs the id", () => {
    expect(errors(schema, expense)?.id).toBeTruthy();
    expect(schema.safeParse({ ...expense, id: "txn1" }).success).toBe(true);
  });

  it("takes a signed, non-zero amount for an adjustment", () => {
    const adjustment = { id: "txn1", kind: "adjustment", amount: "-250.5", occurredOn: TODAY, description: "Fix" };
    expect(toTransactionInput(schema.parse(adjustment))).toMatchObject({ amountMinor: -25_050 });
    expect(errors(schema, { ...adjustment, amount: "0" })?.amount).toBeTruthy();
    expect(errors(schema, { ...adjustment, amount: "20000000" })?.amount).toMatch(/crore/);
  });
});

describe("deleteTransactionsSchema", () => {
  it("takes 1 to 200 ids", () => {
    expect(deleteTransactionsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(deleteTransactionsSchema.safeParse({ ids: Array.from({ length: 200 }, (_, i) => `t${i}`) }).success).toBe(true);
    expect(deleteTransactionsSchema.safeParse({ ids: Array.from({ length: 201 }, (_, i) => `t${i}`) }).success).toBe(false);
    expect(deleteTransactionsSchema.safeParse({}).success).toBe(false);
  });
});

describe("bulkUpdateTransactionsSchema", () => {
  it("needs a category or an account, and a category for a subcategory", () => {
    expect(bulkUpdateTransactionsSchema.safeParse({ ids: ["t1"] }).success).toBe(false);
    expect(bulkUpdateTransactionsSchema.safeParse({ ids: ["t1"], accountId: "a1" }).success).toBe(true);
    expect(bulkUpdateTransactionsSchema.safeParse({ ids: ["t1"], categoryId: "c1", subcategoryId: "s1" }).success).toBe(true);
    expect(bulkUpdateTransactionsSchema.safeParse({ ids: ["t1"], accountId: "a1", subcategoryId: "s1" }).success).toBe(false);
  });
});
