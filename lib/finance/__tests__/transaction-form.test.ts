import { describe, expect, it } from "vitest";

import {
  carryForwardImpact,
  categoryChips,
  defaultOccurredOn,
  impactMessage,
  minorToInput,
  parseAddLink,
  pastMonthHint,
  recentLabel,
  savedToast,
  subcategoryChips,
  suggestDescriptions,
  totalEffectMinor,
  usableRecent,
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

describe("minorToInput", () => {
  it("writes paise the way people type them", () => {
    expect(minorToInput(18_000)).toBe("180");
    expect(minorToInput(18_050)).toBe("180.50");
    expect(minorToInput(5)).toBe("0.05");
    expect(minorToInput(-25_050)).toBe("-250.50");
    expect(minorToInput(0)).toBe("0");
  });
});

describe("totalEffectMinor", () => {
  it("is signed by kind, and zero for a transfer", () => {
    expect(totalEffectMinor("income", 500)).toBe(500);
    expect(totalEffectMinor("expense", 500)).toBe(-500);
    expect(totalEffectMinor("adjustment", -500)).toBe(-500);
    expect(totalEffectMinor("transfer", 500)).toBe(0);
  });
});

describe("carryForwardImpact", () => {
  const today = "2026-12-14";
  const spend = (occurredOn: string, amountMinor: number) => ({ occurredOn, kind: "expense" as const, amountMinor });

  it("lowering a past expense raises the carry-forward from the next month on", () => {
    // Jan 8,000 → 7,500: Feb carries ₹500 more.
    const impact = carryForwardImpact(spend("2026-01-15", 800_000), spend("2026-01-15", 750_000), today);
    expect(impact).toEqual({ month: "2026-02", deltaMinor: 50_000, laterMonths: true });
    expect(impactMessage(impact!)).toBe("Carried forward into Feb 2026 will change by +₹500, and every month after it.");
  });

  it("a raised past expense lowers it", () => {
    const impact = carryForwardImpact(spend("2026-11-03", 10_000), spend("2026-11-03", 60_000), today);
    expect(impact).toEqual({ month: "2026-12", deltaMinor: -50_000, laterMonths: false });
    expect(impactMessage(impact!)).toBe("Carried forward into Dec 2026 will change by −₹500.");
  });

  it("has no impact inside the current month, or when nothing changes", () => {
    expect(carryForwardImpact(spend("2026-12-02", 100), spend("2026-12-09", 900), today)).toBeNull();
    expect(carryForwardImpact(spend("2026-05-02", 100), spend("2026-05-02", 100), today)).toBeNull();
  });

  it("moving a row between months shifts the effect from one to the other", () => {
    const impact = carryForwardImpact(spend("2026-03-10", 1_000), spend("2026-05-10", 1_000), today);
    // Apr: the expense no longer counts yet (+1,000); May: still not counted;
    // from Jun it counts in both, so the change ends there.
    expect(impact).toEqual({ month: "2026-04", deltaMinor: 1_000, laterMonths: true });
    expect(carryForwardImpact(spend("2026-12-01", 1_000), spend("2026-10-01", 1_000), today)).toEqual({
      month: "2026-11",
      deltaMinor: -1_000,
      laterMonths: true,
    });
  });

  it("switching a past expense to a transfer or income changes the total", () => {
    const toIncome = carryForwardImpact(spend("2026-11-03", 10_000), { occurredOn: "2026-11-03", kind: "income", amountMinor: 10_000 }, today);
    expect(toIncome?.deltaMinor).toBe(20_000);
    const toTransfer = carryForwardImpact(spend("2026-11-03", 10_000), { occurredOn: "2026-11-03", kind: "transfer", amountMinor: 10_000 }, today);
    expect(toTransfer?.deltaMinor).toBe(10_000);
    expect(carryForwardImpact({ occurredOn: "2026-11-03", kind: "transfer", amountMinor: 1 }, { occurredOn: "2026-11-09", kind: "transfer", amountMinor: 9 }, today)).toBeNull();
  });

  it("ignores malformed dates", () => {
    expect(carryForwardImpact(spend("nope", 1), spend("2026-01-01", 1), today)).toBeNull();
  });
});

describe("recent combinations", () => {
  const categories = [
    cat("food", { name: "Food" }),
    cat("snacks", { parentId: "food", name: "Snacks" }),
    cat("old", { archived: true }),
    cat("salary", { kind: "income" }),
  ];
  const combo = (extra = {}) => ({
    kind: "expense" as const,
    amountMinor: 20_600,
    categoryId: "food",
    subcategoryId: null,
    description: "Egg",
    accountId: "bank",
    count: 4,
    ...extra,
  });

  it("keeps combinations that can still be saved", () => {
    const list = [
      combo(),
      combo({ categoryId: "old" }),
      combo({ categoryId: "gone" }),
      combo({ categoryId: "salary" }),
      combo({ subcategoryId: "snacks" }),
      combo({ subcategoryId: "salary" }),
    ];
    expect(usableRecent(list, categories)).toEqual([combo(), combo({ subcategoryId: "snacks" })]);
  });

  it("labels with the description, else the (sub)category, and the amount", () => {
    expect(recentLabel(combo(), categories)).toBe("Egg ₹206");
    expect(recentLabel(combo({ description: null }), categories)).toBe("Food ₹206");
    expect(recentLabel(combo({ description: null, subcategoryId: "snacks" }), categories)).toBe("Snacks ₹206");
  });
});
