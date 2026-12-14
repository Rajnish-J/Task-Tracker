import { describe, expect, it } from "vitest";

import { budgetLevel, resolveBudgets, topBudgetsByUse, type BudgetCategory } from "@/lib/finance/budgets";

const category = (id: string, extra: Partial<BudgetCategory> = {}): BudgetCategory => ({
  id,
  parentId: null,
  name: id,
  icon: null,
  color: null,
  archived: false,
  ...extra,
});

const categories = [
  category("food"),
  category("snacks", { parentId: "food" }),
  category("transport"),
  category("rent"),
  category("old", { archived: true }),
];

describe("resolveBudgets", () => {
  // FT-BUDGET-01 acceptance: a ₹8,000 default plus a Dec override of ₹12,000.
  const budgets = [
    { categoryId: "food", month: null, amountMinor: 8_000_00 },
    { categoryId: "food", month: "2026-12-01", amountMinor: 12_000_00 },
  ];

  it("uses the default in a month without an override", () => {
    const { budgets: resolved } = resolveBudgets({ month: "2026-11", budgets, categories, spendByCategory: {} });
    expect(resolved).toMatchObject([{ categoryId: "food", budgetMinor: 8_000_00, source: "default" }]);
  });

  it("lets the month's override win over the default", () => {
    const { budgets: resolved } = resolveBudgets({ month: "2026-12", budgets, categories, spendByCategory: {} });
    expect(resolved).toMatchObject([{ categoryId: "food", budgetMinor: 12_000_00, source: "override" }]);
  });

  it("is order independent", () => {
    const reversed = [...budgets].reverse();
    const { budgets: resolved } = resolveBudgets({ month: "2026-12", budgets: reversed, categories, spendByCategory: {} });
    expect(resolved[0].budgetMinor).toBe(12_000_00);
  });

  it("rolls subcategory spend up and computes remaining and %", () => {
    const { budgets: resolved } = resolveBudgets({
      month: "2026-11",
      budgets,
      categories,
      spendByCategory: { food: 5_000_00, snacks: 1_000_00 },
    });
    expect(resolved[0]).toMatchObject({ spentMinor: 6_000_00, remainingMinor: 2_000_00, pct: 75 });
  });

  it("returns spend without a budget separately, largest first", () => {
    const { budgets: resolved, unbudgeted } = resolveBudgets({
      month: "2026-11",
      budgets,
      categories,
      spendByCategory: { food: 100_00, transport: 300_00, rent: 900_00 },
    });
    expect(resolved.map((budget) => budget.categoryId)).toEqual(["food"]);
    expect(unbudgeted.map((spend) => [spend.categoryId, spend.spentMinor])).toEqual([
      ["rent", 900_00],
      ["transport", 300_00],
    ]);
  });

  it("hides budgets of archived categories and of subcategories", () => {
    const { budgets: resolved } = resolveBudgets({
      month: "2026-11",
      budgets: [
        { categoryId: "old", month: null, amountMinor: 100_00 },
        { categoryId: "snacks", month: null, amountMinor: 100_00 },
      ],
      categories,
      spendByCategory: {},
    });
    expect(resolved).toEqual([]);
  });

  it("goes negative when over budget", () => {
    const { budgets: resolved } = resolveBudgets({
      month: "2026-11",
      budgets,
      categories,
      spendByCategory: { food: 10_000_00 },
    });
    expect(resolved[0]).toMatchObject({ remainingMinor: -2_000_00, pct: 125 });
  });
});

describe("budgetLevel", () => {
  it("uses the 80% and 100% thresholds", () => {
    expect(budgetLevel(0)).toBe("neutral");
    expect(budgetLevel(79.9)).toBe("neutral");
    expect(budgetLevel(80)).toBe("warning");
    expect(budgetLevel(100)).toBe("warning");
    expect(budgetLevel(100.1)).toBe("over");
  });
});

describe("topBudgetsByUse", () => {
  it("keeps the highest % used, ties broken by spend", () => {
    const make = (categoryId: string, pct: number, spentMinor: number) => ({
      categoryId,
      name: categoryId,
      icon: null,
      color: null,
      budgetMinor: 1,
      source: "default" as const,
      spentMinor,
      remainingMinor: 0,
      pct,
    });
    const top = topBudgetsByUse(
      [make("a", 10, 1), make("b", 90, 1), make("c", 90, 5), make("d", 120, 1), make("e", 50, 1), make("f", 5, 1)],
      5,
    );
    expect(top.map((budget) => budget.categoryId)).toEqual(["d", "c", "b", "e", "a"]);
  });
});
