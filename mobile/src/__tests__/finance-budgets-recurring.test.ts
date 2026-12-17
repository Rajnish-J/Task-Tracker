import { budgetCaption, budgetLevel, clearBody, setBody, validateBudget, validateClear } from "~/lib/finance/budgets";
import { dueTotal, emptyRule, monthOptions, ruleBody, ruleFormFrom, validateOccurrence, validateRule } from "~/lib/finance/recurring";
import type { RuleRow } from "~/lib/finance/types";

const today = "2026-12-17";

describe("finance budgets", () => {
  it("sends a month only for an override", () => {
    expect(setBody("c1", "8,000", "default", "2026-12")).toEqual({ categoryId: "c1", amount: "8,000", scope: "default" });
    expect(setBody("c1", "8,000", "month", "2026-12")).toMatchObject({ scope: "month", month: "2026-12" });
    expect(clearBody("c1", "month", "2026-12")).toMatchObject({ month: "2026-12" });
  });

  it("validates with the web's schemas", () => {
    expect(validateBudget("c1", "8,000", "default", "2026-12")).toEqual({});
    expect(validateBudget("c1", "0", "default", "2026-12").amount).toBeTruthy();
    expect(validateBudget("", "100", "default", "2026-12").categoryId).toBeTruthy();
    expect(validateClear("c1", "month", "2026-12")).toEqual({});
  });

  it("levels and captions follow the web", () => {
    expect(budgetLevel(79)).toBe("neutral");
    expect(budgetLevel(80)).toBe("warning");
    expect(budgetLevel(101)).toBe("over");
    expect(budgetCaption(9_000, 8_000, -1_000)).toEqual({ left: "₹90 of ₹80", right: "₹10 over" });
  });
});

const rule = (over: Partial<RuleRow> = {}): RuleRow => ({
  id: "r1", kind: "expense", mode: "confirm", paused: false, amountMinor: 49_900, description: "Netflix", dayOfMonth: 5, startMonth: "2026-01-01",
  endMonth: null, accountId: "a1", accountName: "Bank", accountArchived: false, toAccountId: null, toAccountName: null, categoryId: "c1",
  subcategoryId: null, categoryName: "Bills", categoryIcon: null, status: "active", nextDue: "2027-01-05", ...over,
});

describe("finance recurring", () => {
  it("round-trips a rule into the form and body", () => {
    const f = ruleFormFrom(rule());
    expect(f).toMatchObject({ amount: "499", startMonth: "2026-01", endMonth: "", dayOfMonth: "5", mode: "confirm" });
    expect(ruleBody(f)).toMatchObject({ kind: "expense", categoryId: "c1", startMonth: "2026-01" });
    expect(ruleBody({ ...f, kind: "transfer", toAccountId: "a2" })).not.toHaveProperty("categoryId");
  });

  it("validates with the web's schema", () => {
    expect(validateRule(ruleFormFrom(rule()), today)).toEqual({});
    expect(validateRule({ ...ruleFormFrom(rule()), dayOfMonth: "32" }, today).dayOfMonth).toBeTruthy();
    expect(validateRule({ ...ruleFormFrom(rule()), endMonth: "2025-12" }, today)).not.toEqual({});
    expect(validateRule({ ...emptyRule(today, "a1"), kind: "transfer", toAccountId: "a1", amount: "10" }, today).toAccountId).toMatch(/two different/);
    expect(validateRule({ ...emptyRule(today, "a1"), startMonth: "2029-12", categoryId: "c1", amount: "10" }, today).startMonth).toMatch(/24 months/);
  });

  it("checks a post amount and totals what is due", () => {
    expect(validateOccurrence("r1", "2026-12")).toEqual({});
    expect(validateOccurrence("r1", "2026-12", 0).amountMinor).toBeTruthy();
    expect(dueTotal([{ rule: { amountMinor: 100 } }, { rule: { amountMinor: 250 } }])).toBe(350);
    expect(monthOptions(today)[0].value).toBe("2025-12");
    expect(monthOptions(today)).toHaveLength(37);
  });
});
