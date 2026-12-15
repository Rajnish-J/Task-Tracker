import { describe, expect, it } from "vitest";

import {
  applyBudgetEdit,
  budgetHintText,
  budgetLevel,
  budgetWarningFor,
  budgetWarningText,
  buildBudgetsView,
  crossedBudgetLevel,
  daysLeftHint,
  hasOverBudget,
  planCopy,
  previousMonthOf,
  resolveBudgets,
  suggestBudget,
  summariseBudgets,
  topBudgetsByUse,
  type BudgetCategory,
  type ResolvedBudget,
} from "@/lib/finance/budgets";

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

  it("reports both the default and the override", () => {
    const { budgets: resolved } = resolveBudgets({ month: "2026-12", budgets, categories, spendByCategory: {} });
    expect(resolved[0]).toMatchObject({ defaultMinor: 8_000_00, overrideMinor: 12_000_00 });
    const [november] = resolveBudgets({ month: "2026-11", budgets, categories, spendByCategory: {} }).budgets;
    expect(november).toMatchObject({ defaultMinor: 8_000_00, overrideMinor: null });
  });

  it("resolves an override with no default", () => {
    const { budgets: resolved } = resolveBudgets({
      month: "2026-12",
      budgets: [{ categoryId: "food", month: "2026-12-01", amountMinor: 5_00 }],
      categories,
      spendByCategory: {},
    });
    expect(resolved[0]).toMatchObject({ budgetMinor: 5_00, source: "override", defaultMinor: null });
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
      defaultMinor: 1,
      overrideMinor: null,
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

const row = (over: Partial<ResolvedBudget> = {}): ResolvedBudget => ({
  categoryId: "food",
  name: "Food",
  icon: null,
  color: null,
  budgetMinor: 8_000_00,
  source: "default",
  defaultMinor: 8_000_00,
  overrideMinor: null,
  spentMinor: 6_000_00,
  remainingMinor: 2_000_00,
  pct: 75,
  ...over,
});

describe("summariseBudgets", () => {
  it("totals the budgeted categories and counts those over 100%", () => {
    const summary = summariseBudgets([
      row(),
      row({ categoryId: "rent", budgetMinor: 1_000_00, spentMinor: 1_200_00, remainingMinor: -200_00, pct: 120 }),
      row({ categoryId: "fun", budgetMinor: 500_00, spentMinor: 500_00, remainingMinor: 0, pct: 100 }),
    ]);
    expect(summary).toEqual({ budgetedMinor: 9_500_00, spentMinor: 7_700_00, remainingMinor: 1_800_00, overCount: 1 });
  });

  it("is zero without budgets", () => {
    expect(summariseBudgets([])).toEqual({ budgetedMinor: 0, spentMinor: 0, remainingMinor: 0, overCount: 0 });
  });
});

describe("daysLeftHint", () => {
  it("divides what is left over the days left, today included", () => {
    // 2026-12-14: 18 days incl. today; ₹9,000 / 18 = ₹500.
    expect(daysLeftHint("2026-12", "2026-12-14", 9_000_00)).toBe("18 days left · ₹500/day to stay on budget");
  });

  it("rounds the daily amount down to whole paise", () => {
    expect(daysLeftHint("2026-12", "2026-12-14", 100)).toBe("18 days left · ₹0.05/day to stay on budget");
  });

  it("says one day on the last day", () => {
    expect(daysLeftHint("2026-12", "2026-12-31", 300_00)).toBe("1 day left · ₹300/day to stay on budget");
  });

  it("says over budget when nothing is left", () => {
    expect(daysLeftHint("2026-12", "2026-12-14", 0)).toBe("18 days left · over budget");
    expect(daysLeftHint("2026-12", "2026-12-14", -5_00)).toBe("18 days left · over budget");
  });

  it("is absent for a past month", () => {
    expect(daysLeftHint("2026-11", "2026-12-14", 1_000_00)).toBeNull();
  });
});

describe("suggestBudget", () => {
  it("averages to whole rupees", () => {
    expect(suggestBudget(48_000_00)).toBe(8_000_00);
    expect(suggestBudget(100_00)).toBe(17_00);
  });

  it("is null without spend or when it rounds to nothing", () => {
    expect(suggestBudget(0)).toBeNull();
    expect(suggestBudget(-5)).toBeNull();
    expect(suggestBudget(100)).toBeNull();
    expect(suggestBudget(100, 0)).toBeNull();
  });
});

describe("buildBudgetsView", () => {
  const cats = [
    category("food", { icon: "🍔" }),
    category("snacks", { parentId: "food" }),
    category("transport"),
    category("rent"),
    category("fun"),
    category("old", { archived: true }),
  ];
  const resolved = resolveBudgets({
    month: "2026-12",
    budgets: [{ categoryId: "food", month: null, amountMinor: 8_000_00 }],
    categories: cats,
    spendByCategory: { food: 1_000_00, transport: 300_00, old: 50_00 },
  });
  const view = buildBudgetsView({
    month: "2026-12",
    today: "2026-12-14",
    resolved,
    categories: cats,
    history: { transport: 6_000_00, rent: 60_00 },
  });

  it("carries the budgeted rows and whether the month is the current one", () => {
    expect(view.rows.map((r) => r.categoryId)).toEqual(["food"]);
    expect(view.isCurrentMonth).toBe(true);
  });

  it("lists spend without a budget, with the average as the suggestion, but not archived categories", () => {
    expect(view.unbudgeted).toMatchObject([{ categoryId: "transport", spentMinor: 300_00, suggestionMinor: 1_000_00 }]);
  });

  it("lists the other active categories, suggesting only where there is history", () => {
    expect(view.others).toEqual([
      { categoryId: "fun", name: "fun", icon: null, suggestionMinor: null },
      { categoryId: "rent", name: "rent", icon: null, suggestionMinor: 10_00 },
    ]);
  });

  it("flags a past month", () => {
    const past = buildBudgetsView({ month: "2026-11", today: "2026-12-14", resolved, categories: cats, history: {} });
    expect(past.isCurrentMonth).toBe(false);
  });
});

describe("applyBudgetEdit", () => {
  it("leaves other rows alone", () => {
    const other = row({ categoryId: "rent" });
    expect(applyBudgetEdit(other, { categoryId: "food", scope: "default", amountMinor: 1_00 })).toBe(other);
  });

  it("changes the default and re-derives remaining and %", () => {
    expect(applyBudgetEdit(row(), { categoryId: "food", scope: "default", amountMinor: 12_000_00 })).toMatchObject({
      budgetMinor: 12_000_00,
      defaultMinor: 12_000_00,
      source: "default",
      remainingMinor: 6_000_00,
      pct: 50,
    });
  });

  it("makes a month edit an override", () => {
    expect(applyBudgetEdit(row(), { categoryId: "food", scope: "month", amountMinor: 4_000_00 })).toMatchObject({
      budgetMinor: 4_000_00,
      overrideMinor: 4_000_00,
      defaultMinor: 8_000_00,
      source: "override",
      remainingMinor: -2_000_00,
      pct: 150,
    });
  });

  it("changes nothing this month for a default edit under an override", () => {
    const overridden = row({ budgetMinor: 4_000_00, source: "override", overrideMinor: 4_000_00 });
    expect(applyBudgetEdit(overridden, { categoryId: "food", scope: "default", amountMinor: 1_000_00 })).toMatchObject({
      budgetMinor: 4_000_00,
      defaultMinor: 1_000_00,
      source: "override",
    });
  });
});

describe("crossedBudgetLevel", () => {
  it("reports the level newly reached", () => {
    expect(crossedBudgetLevel(70, 85)).toBe("warning");
    expect(crossedBudgetLevel(70, 120)).toBe("over");
    expect(crossedBudgetLevel(85, 101)).toBe("over");
  });

  it("is quiet while staying in a level or going down", () => {
    expect(crossedBudgetLevel(10, 70)).toBeNull();
    expect(crossedBudgetLevel(85, 95)).toBeNull();
    expect(crossedBudgetLevel(101, 150)).toBeNull();
    expect(crossedBudgetLevel(120, 50)).toBeNull();
  });

  it("treats exactly 80% as the warning and exactly 100% as still warning", () => {
    expect(crossedBudgetLevel(79, 80)).toBe("warning");
    expect(crossedBudgetLevel(90, 100)).toBeNull();
  });
});

describe("budgetWarningFor", () => {
  it("warns once at the 80% crossing and once over 100%", () => {
    // ₹8,000 budget, ₹6,000 spent.
    expect(budgetWarningFor("Food", 8_000_00, 6_000_00, 500_00)).toEqual({ categoryName: "Food", level: "warning", pct: 81.25 });
    expect(budgetWarningFor("Food", 8_000_00, 6_500_00, 500_00)).toBeNull();
    expect(budgetWarningFor("Food", 8_000_00, 7_800_00, 500_00)).toMatchObject({ level: "over" });
    expect(budgetWarningFor("Food", 8_000_00, 8_300_00, 500_00)).toBeNull();
  });

  it("ignores a missing budget", () => {
    expect(budgetWarningFor("Food", 0, 0, 100)).toBeNull();
  });
});

describe("budget text", () => {
  it("words the warning", () => {
    expect(budgetWarningText({ categoryName: "Food", level: "warning", pct: 84.4 })).toBe(
      "Food has used 84% of its monthly budget.",
    );
    expect(budgetWarningText({ categoryName: "Food", level: "over", pct: 101.6 })).toBe(
      "Over budget: Food is at 102% of its monthly budget.",
    );
  });

  it("words the add-dialog hint, with and without an amount", () => {
    expect(budgetHintText("Food", 8_000_00, 6_200_00, 320_00)).toEqual({
      text: "Food: ₹6,200 of ₹8,000 used · this makes it 82%",
      level: "warning",
    });
    expect(budgetHintText("Food", 8_000_00, 6_200_00, null)).toEqual({ text: "Food: ₹6,200 of ₹8,000 used", level: "neutral" });
    expect(budgetHintText("Food", 8_000_00, 100_00, 0)).toEqual({ text: "Food: ₹100 of ₹8,000 used", level: "neutral" });
    expect(budgetHintText("Food", 8_000_00, 7_900_00, 500_00).level).toBe("over");
  });
});

describe("hasOverBudget", () => {
  it("is true only for a category over 100%", () => {
    expect(hasOverBudget([row({ pct: 100 }), row({ pct: 99 })])).toBe(false);
    expect(hasOverBudget([row({ pct: 100.5 })])).toBe(true);
    expect(hasOverBudget([])).toBe(false);
  });
});

describe("planCopy", () => {
  const prev = [row({ categoryId: "food", name: "Food", budgetMinor: 8_000_00 }), row({ categoryId: "rent", name: "Rent", budgetMinor: 9_000_00 })];

  it("creates an override for each category without one", () => {
    const plan = planCopy(prev, [], new Map());
    expect(plan.toCreate.map((item) => [item.categoryId, item.amountMinor])).toEqual([
      ["food", 8_000_00],
      ["rent", 9_000_00],
    ]);
    expect(plan.toOverwrite).toEqual([]);
    expect(plan.unchanged).toBe(0);
  });

  it("lists existing overrides that would change, with the old amount", () => {
    const plan = planCopy(prev, [row({ categoryId: "food", budgetMinor: 5_000_00 })], new Map([["food", 5_000_00]]));
    expect(plan.toOverwrite).toMatchObject([{ categoryId: "food", fromMinor: 5_000_00, amountMinor: 8_000_00 }]);
    expect(plan.toCreate.map((item) => item.categoryId)).toEqual(["rent"]);
  });

  it("writes nothing where this month already pays the same amount", () => {
    const plan = planCopy(
      prev,
      [row({ categoryId: "food", budgetMinor: 8_000_00 }), row({ categoryId: "rent", budgetMinor: 9_000_00 })],
      new Map([["rent", 9_000_00]]),
    );
    expect(plan).toEqual({ toCreate: [], toOverwrite: [], unchanged: 2 });
  });

  it("finds the previous month, across a year", () => {
    expect(previousMonthOf("2026-01")).toBe("2025-12");
  });
});
