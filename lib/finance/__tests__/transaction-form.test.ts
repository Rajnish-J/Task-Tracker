import { describe, expect, it } from "vitest";

import {
  categoryChips,
  defaultOccurredOn,
  parseAddLink,
  pastMonthHint,
  savedToast,
  subcategoryChips,
  suggestDescriptions,
  yesterdayOf,
  type FormCategory,
} from "@/lib/finance/transaction-form";

const cat = (id: string, extra: Partial<FormCategory> = {}): FormCategory => ({
  id,
  kind: "expense",
  parentId: null,
  name: id,
  icon: null,
  archived: false,
  ...extra,
});

describe("categoryChips", () => {
  const categories = [
    cat("food"),
    cat("travel"),
    cat("rent"),
    cat("snacks", { parentId: "food" }),
    cat("salary", { kind: "income" }),
    cat("old", { archived: true }),
  ];

  it("lists top-level categories of the kind, most used first, ties in the user's order", () => {
    expect(categoryChips(categories, "expense", { travel: 5, rent: 5, food: 1 }).map((c) => c.id)).toEqual([
      "travel",
      "rent",
      "food",
    ]);
    expect(categoryChips(categories, "income", {}).map((c) => c.id)).toEqual(["salary"]);
  });

  it("hides archived categories unless the row already uses one", () => {
    expect(categoryChips(categories, "expense", {}, "old").map((c) => c.id)).toContain("old");
    expect(categoryChips(categories, "expense", {}).map((c) => c.id)).not.toContain("old");
  });

  it("lists a category's subcategories", () => {
    expect(subcategoryChips(categories, "food").map((c) => c.id)).toEqual(["snacks"]);
    expect(subcategoryChips(categories, "travel")).toEqual([]);
  });
});

describe("defaultOccurredOn", () => {
  it("is today, or the 1st of a past selected month", () => {
    expect(defaultOccurredOn("2026-12-14", null)).toBe("2026-12-14");
    expect(defaultOccurredOn("2026-12-14", "2026-12")).toBe("2026-12-14");
    expect(defaultOccurredOn("2026-12-14", "2026-05")).toBe("2026-05-01");
  });

  it("finds yesterday across a month boundary", () => {
    expect(yesterdayOf("2026-12-01")).toBe("2026-11-30");
  });
});

describe("pastMonthHint", () => {
  it("only warns for a past month", () => {
    expect(pastMonthHint("2026-12-01", "2026-12-14")).toBeNull();
    expect(pastMonthHint("2026-05-20", "2026-12-14")).toBe(
      "This changes the carried-forward amount for every month after May 2026.",
    );
    expect(pastMonthHint("nonsense", "2026-12-14")).toBeNull();
  });
});

describe("suggestDescriptions", () => {
  const history = [
    { categoryId: "food", description: "Egg" },
    { categoryId: "travel", description: "Metro" },
    { categoryId: "food", description: "Sweet egg roll" },
    { categoryId: "food", description: "egg" },
  ];

  it("prefers the category's own history, then prefix matches, without repeats", () => {
    expect(suggestDescriptions(history, "food", "eg")).toEqual(["Egg", "Sweet egg roll"]);
    expect(suggestDescriptions(history, "travel", "")).toEqual(["Metro", "Egg", "Sweet egg roll"]);
  });

  it("doesn't suggest what was already typed in full", () => {
    expect(suggestDescriptions(history, "food", "Egg")).toEqual(["Sweet egg roll"]);
  });

  it("respects the limit", () => {
    expect(suggestDescriptions(history, null, "", 1)).toHaveLength(1);
  });
});

describe("savedToast", () => {
  it("names the amount, category and subcategory", () => {
    expect(savedToast("expense", 18_000, { category: "Food & Dining", subcategory: "Snacks" })).toBe(
      "Expense ₹180 · Food & Dining › Snacks",
    );
    expect(savedToast("income", 5_000_000, { category: "Salary" })).toBe("Income ₹50,000 · Salary");
    expect(savedToast("transfer", 50_000, { from: "Bank", to: "Cash" })).toBe("Transfer ₹500 · Bank → Cash");
    expect(savedToast("expense", 100, {})).toBe("Expense ₹1");
  });
});

describe("parseAddLink", () => {
  const data = {
    accounts: [
      { id: "bank", name: "Bank", archived: false },
      { id: "old", name: "Old", archived: true },
    ],
    categories: [cat("food"), cat("snacks", { parentId: "food" }), cat("salary", { kind: "income" })],
  };
  const params = (query: string) => new URLSearchParams(query);

  it("opens on the named tab and ignores anything else", () => {
    expect(parseAddLink(params("add=income"), data, "2026-12-14")).toEqual({ kind: "income" });
    expect(parseAddLink(params("add=adjustment"), data, "2026-12-14")).toBeNull();
    expect(parseAddLink(params("add="), data, "2026-12-14")).toBeNull();
    expect(parseAddLink(params(""), data, "2026-12-14")).toBeNull();
  });

  it("keeps valid prefills", () => {
    expect(parseAddLink(params("add=expense&account=bank&category=food&date=2026-12-01"), data, "2026-12-14")).toEqual({
      kind: "expense",
      accountId: "bank",
      categoryId: "food",
      occurredOn: "2026-12-01",
    });
  });

  it("drops prefills that don't fit", () => {
    const link = parseAddLink(
      params("add=expense&account=old&category=salary&date=2027-01-01"),
      data,
      "2026-12-14",
    );
    expect(link).toEqual({ kind: "expense" });
    expect(parseAddLink(params("add=expense&category=snacks"), data, "2026-12-14")).toEqual({ kind: "expense" });
    expect(parseAddLink(params("add=transfer&category=food"), data, "2026-12-14")).toEqual({ kind: "transfer" });
    expect(parseAddLink(params("add=expense&account=nope&date=2026-02-30"), data, "2026-12-14")).toEqual({
      kind: "expense",
    });
    expect(parseAddLink(params("add=expense&date=2010-01-01"), data, "2026-12-14")).toEqual({ kind: "expense" });
  });
});
