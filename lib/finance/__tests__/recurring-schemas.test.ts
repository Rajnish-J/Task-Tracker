import { describe, expect, it } from "vitest";

import { recurringRuleSchema, ruleTargetSchema, toFinanceFieldErrors, toRuleInput, updateRecurringRuleSchema } from "@/lib/finance/schemas";

const today = "2026-12-15";

const expense = {
  kind: "expense",
  amount: "₹1,299",
  accountId: "acc1",
  categoryId: "cat1",
  dayOfMonth: 27,
  startMonth: "2026-12",
  mode: "confirm",
};

function errors(input: unknown, schema = recurringRuleSchema(today)) {
  const result = schema.safeParse(input);
  return result.success ? null : toFinanceFieldErrors(result.error);
}

describe("recurringRuleSchema", () => {
  it("parses an expense rule into paise with no end month", () => {
    expect(toRuleInput(recurringRuleSchema(today).parse(expense))).toEqual({
      kind: "expense",
      amountMinor: 1_299_00,
      accountId: "acc1",
      categoryId: "cat1",
      subcategoryId: undefined,
      description: undefined,
      dayOfMonth: 27,
      startMonth: "2026-12",
      endMonth: null,
      mode: "confirm",
    });
  });

  it("accepts the day as text and an empty end month", () => {
    const parsed = recurringRuleSchema(today).parse({ ...expense, dayOfMonth: "31", endMonth: "" });
    expect(parsed).toMatchObject({ dayOfMonth: 31, endMonth: null });
  });

  it("needs a category for income and expense, not for a transfer", () => {
    expect(errors({ ...expense, categoryId: undefined })).toHaveProperty("categoryId");
    expect(errors({ ...expense, kind: "income", categoryId: "" })).toHaveProperty("categoryId");
    expect(
      errors({ kind: "transfer", amount: "500", accountId: "a", toAccountId: "b", dayOfMonth: 1, startMonth: "2026-12", mode: "auto" }),
    ).toBeNull();
  });

  it("refuses a transfer to the same account and an adjustment kind", () => {
    expect(
      errors({ kind: "transfer", amount: "500", accountId: "a", toAccountId: "a", dayOfMonth: 1, startMonth: "2026-12", mode: "confirm" }),
    ).toEqual({ toAccountId: "Choose two different accounts." });
    expect(errors({ ...expense, kind: "adjustment" })).toHaveProperty("kind");
  });

  it("keeps the day between 1 and 31", () => {
    for (const day of [0, 32, 1.5, "abc", ""]) {
      expect(errors({ ...expense, dayOfMonth: day })).toEqual({ dayOfMonth: "Enter a day from 1 to 31." });
    }
    for (const day of [1, 15, 31]) expect(errors({ ...expense, dayOfMonth: day })).toBeNull();
  });

  it("needs an end month on or after the start month", () => {
    expect(errors({ ...expense, startMonth: "2026-12", endMonth: "2026-11" })).toEqual({
      endMonth: "The end month can't be before the start month.",
    });
    expect(errors({ ...expense, startMonth: "2026-12", endMonth: "2026-12" })).toBeNull();
  });

  it("rejects bad months and a start more than 24 months ahead", () => {
    expect(errors({ ...expense, startMonth: "2026-13" })).toEqual({ startMonth: "Choose a valid month." });
    expect(errors({ ...expense, startMonth: "2028-12" })).toBeNull();
    expect(errors({ ...expense, startMonth: "2029-01" })).toHaveProperty("startMonth");
  });

  it("allows 1 paise up to ₹1 crore, and a known mode", () => {
    expect(errors({ ...expense, amount: "0" })).toEqual({ amount: "Enter an amount above zero." });
    expect(errors({ ...expense, amount: "1,00,00,000.01" })).toEqual({ amount: "That amount is above ₹1 crore." });
    expect(errors({ ...expense, mode: "sometimes" })).toHaveProperty("mode");
  });
});

describe("updateRecurringRuleSchema and ruleTargetSchema", () => {
  it("needs a well-formed rule id", () => {
    const schema = updateRecurringRuleSchema(today);
    expect(errors({ ...expense, id: "rule1" }, schema)).toBeNull();
    expect(errors({ ...expense }, schema)).toHaveProperty("id");
    expect(errors({ ...expense, id: "A;b" }, schema)).toHaveProperty("id");
  });

  it("targets one rule by id", () => {
    expect(ruleTargetSchema.safeParse({ id: "rule1" }).success).toBe(true);
    expect(ruleTargetSchema.safeParse({ id: "" }).success).toBe(false);
  });
});
