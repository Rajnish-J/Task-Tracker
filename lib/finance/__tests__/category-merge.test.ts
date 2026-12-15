import { describe, expect, it } from "vitest";

import { mergeRefusal, planBudgetMerge, splitChildren } from "@/lib/finance/category-merge";

const top = (id: string, kind: "expense" | "income" = "expense") => ({ id, kind, parentId: null });
const sub = (id: string, parentId: string, kind: "expense" | "income" = "expense") => ({ id, kind, parentId });

describe("mergeRefusal", () => {
  it("allows a category into another of the same kind", () => {
    expect(mergeRefusal(top("a"), top("b"))).toBeNull();
  });

  it("refuses merging a category into itself", () => {
    expect(mergeRefusal(top("a"), top("a"))).toMatch(/different/);
  });

  it("refuses crossing kinds", () => {
    expect(mergeRefusal(top("a"), top("b", "income"))).toMatch(/Expense or within Income/);
  });

  it("refuses merging a category into its own subcategory", () => {
    expect(mergeRefusal(top("a"), sub("c", "a"))).toMatch(/own subcategory/);
  });

  it("refuses merging a category into someone else's subcategory", () => {
    expect(mergeRefusal(top("a"), sub("c", "b"))).toMatch(/not into one of its subcategories/);
  });

  it("allows a subcategory into its category, another category or another subcategory", () => {
    expect(mergeRefusal(sub("c", "a"), top("a"))).toBeNull();
    expect(mergeRefusal(sub("c", "a"), top("b"))).toBeNull();
    expect(mergeRefusal(sub("c", "a"), sub("d", "b"))).toBeNull();
  });
});

describe("planBudgetMerge", () => {
  it("moves a budget the target doesn't have", () => {
    const plan = planBudgetMerge([{ month: null, amountMinor: 3000_00 }], []);
    expect(plan.moves).toEqual([{ month: null, amountMinor: 3000_00 }]);
    expect(plan.sums).toEqual([]);
  });

  it("adds budgets that exist on both sides, per month", () => {
    const plan = planBudgetMerge(
      [
        { month: null, amountMinor: 3000_00 },
        { month: "2026-12-01", amountMinor: 1000_00 },
        { month: "2026-11-01", amountMinor: 500_00 },
      ],
      [
        { month: null, amountMinor: 5000_00 },
        { month: "2026-12-01", amountMinor: 200_00 },
      ],
    );
    expect(plan.moves).toEqual([{ month: "2026-11-01", amountMinor: 500_00 }]);
    expect(plan.sums).toEqual([
      { month: null, fromMinor: 3000_00, intoMinor: 5000_00, totalMinor: 8000_00 },
      { month: "2026-12-01", fromMinor: 1000_00, intoMinor: 200_00, totalMinor: 1200_00 },
    ]);
  });
});

describe("splitChildren", () => {
  it("merges same-named subcategories and moves the rest", () => {
    const from = [
      { id: "1", nameNormalized: "diet" },
      { id: "2", nameNormalized: "accessories" },
    ];
    const into = [{ id: "9", nameNormalized: "diet" }];
    const split = splitChildren(from, into);
    expect(split.merged).toEqual([[from[0], into[0]]]);
    expect(split.moved).toEqual([from[1]]);
  });
});
