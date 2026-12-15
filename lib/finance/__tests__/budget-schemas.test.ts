import { describe, expect, it } from "vitest";

import { bulkBudgetsSchema, clearBudgetSchema, copyBudgetsSchema, promoteBudgetsSchema, setBudgetSchema, toFinanceFieldErrors } from "@/lib/finance/schemas";

function errors(schema: { safeParse: (value: unknown) => unknown }, input: unknown) {
  const result = schema.safeParse(input) as { success: boolean; error?: Parameters<typeof toFinanceFieldErrors>[0] };
  return result.success ? null : toFinanceFieldErrors(result.error!);
}

describe("setBudgetSchema", () => {
  it("parses a default budget into paise with no month", () => {
    expect(setBudgetSchema.parse({ categoryId: "cat1", amount: "₹8,000", scope: "default", month: "2026-12" })).toEqual({
      categoryId: "cat1",
      scope: "default",
      month: null,
      amountMinor: 8_000_00,
    });
  });

  it("keeps the month of an override", () => {
    expect(setBudgetSchema.parse({ categoryId: "cat1", amount: "12000", scope: "month", month: "2026-12" })).toMatchObject({
      scope: "month",
      month: "2026-12",
      amountMinor: 12_000_00,
    });
  });

  it("needs a month for an override", () => {
    expect(errors(setBudgetSchema, { categoryId: "cat1", amount: "100", scope: "month" })).toEqual({
      month: "Choose a month for this budget.",
    });
    expect(errors(setBudgetSchema, { categoryId: "cat1", amount: "100", scope: "month", month: null })).toHaveProperty("month");
  });

  it("rejects a malformed month", () => {
    expect(errors(setBudgetSchema, { categoryId: "cat1", amount: "100", scope: "month", month: "2026-13" })).toEqual({
      month: "Choose a valid month.",
    });
  });

  it("allows 1 paise up to ₹1 crore and nothing else", () => {
    const ok = (amount: string) => setBudgetSchema.safeParse({ categoryId: "c", amount, scope: "default" }).success;
    expect(ok("0.01")).toBe(true);
    expect(ok("1,00,00,000")).toBe(true);
    expect(ok("0")).toBe(false);
    expect(ok("-5")).toBe(false);
    expect(ok("1,00,00,000.01")).toBe(false);
    expect(ok("abc")).toBe(false);
    expect(errors(setBudgetSchema, { categoryId: "c", amount: "0", scope: "default" })).toEqual({
      amount: "Enter an amount above zero.",
    });
  });

  it("rejects a missing or unsafe category id and an unknown scope", () => {
    expect(errors(setBudgetSchema, { categoryId: "", amount: "5", scope: "default" })).toHaveProperty("categoryId");
    expect(errors(setBudgetSchema, { categoryId: "A b;", amount: "5", scope: "default" })).toHaveProperty("categoryId");
    expect(errors(setBudgetSchema, { categoryId: "c", amount: "5", scope: "week" })).toHaveProperty("scope");
  });
});

describe("clearBudgetSchema", () => {
  it("targets the default or one month", () => {
    expect(clearBudgetSchema.parse({ categoryId: "c", scope: "default", month: "2026-12" })).toEqual({
      categoryId: "c",
      scope: "default",
      month: null,
    });
    expect(clearBudgetSchema.parse({ categoryId: "c", scope: "month", month: "2026-12" })).toEqual({
      categoryId: "c",
      scope: "month",
      month: "2026-12",
    });
  });

  it("needs a month for an override", () => {
    expect(errors(clearBudgetSchema, { categoryId: "c", scope: "month" })).toHaveProperty("month");
  });
});

describe("copy and promote schemas", () => {
  it("need a valid month", () => {
    expect(copyBudgetsSchema.parse({ month: "2026-12", overwrite: true })).toEqual({ month: "2026-12", overwrite: true });
    expect(errors(copyBudgetsSchema, { month: "soon" })).toEqual({ month: "Choose a valid month." });
    expect(errors(promoteBudgetsSchema, {})).toHaveProperty("month");
  });
});

describe("bulkBudgetsSchema", () => {
  it("parses amounts into paise for the scope", () => {
    expect(
      bulkBudgetsSchema.parse({ scope: "month", month: "2026-12", items: [{ categoryId: "a", amount: "1,000" }, { categoryId: "b", amount: "50.5" }] }),
    ).toEqual({
      scope: "month",
      month: "2026-12",
      items: [
        { categoryId: "a", amountMinor: 1_000_00 },
        { categoryId: "b", amountMinor: 50_50 },
      ],
    });
    expect(bulkBudgetsSchema.parse({ scope: "default", month: "2026-12", items: [{ categoryId: "a", amount: "1" }] }).month).toBeNull();
  });

  it("refuses an empty list, a repeat, a bad amount and a missing month", () => {
    expect(errors(bulkBudgetsSchema, { scope: "default", items: [] })).toHaveProperty("items");
    expect(
      errors(bulkBudgetsSchema, { scope: "default", items: [{ categoryId: "a", amount: "1" }, { categoryId: "a", amount: "2" }] }),
    ).toHaveProperty("items");
    expect(errors(bulkBudgetsSchema, { scope: "default", items: [{ categoryId: "a", amount: "0" }] })).toHaveProperty("items");
    expect(errors(bulkBudgetsSchema, { scope: "month", items: [{ categoryId: "a", amount: "1" }] })).toHaveProperty("month");
  });
});
