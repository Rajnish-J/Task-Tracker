import { describe, expect, it } from "vitest";

import { FinanceValidationError } from "@/lib/finance/errors";
import {
  assertAmountInRange,
  assertCategoryDepth,
  assertCategoryMatchesKind,
  assertMergeCompatible,
  assertNotArchived,
  assertNotFutureDate,
  assertOpeningDateBeforeFirstTxn,
  assertOwnedAccounts,
  assertSubcategoryOf,
  assertTopLevelCategory,
} from "@/lib/finance/rules";

// One failing and one passing case per rule (spec 13 FT-VALID-02).

function failure(run: () => unknown): FinanceValidationError {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(FinanceValidationError);
    return error as FinanceValidationError;
  }
  throw new Error("expected the rule to throw");
}

const open = { archivedAt: null };
const archived = { archivedAt: new Date("2026-01-01") };

describe("assertOwnedAccounts", () => {
  it("passes when every named account came back from the user-scoped query", () => {
    const byId = assertOwnedAccounts([{ id: "a", ...open }], [["accountId", "a"], ["toAccountId", undefined]]);
    expect(byId.get("a")).toBeDefined();
  });

  it("reports a missing or foreign account as not found, on its field", () => {
    const error = failure(() => assertOwnedAccounts([{ id: "a", ...open }], [["accountId", "a"], ["toAccountId", "b"]]));
    expect(error.code).toBe("not_found");
    expect(error.fieldErrors).toEqual({ toAccountId: "Account not found." });
  });
});

describe("assertNotArchived", () => {
  it("allows an archived row an existing transaction already uses", () => {
    expect(() => assertNotArchived(archived, { field: "accountId", noun: "account", forNew: false })).not.toThrow();
    expect(() => assertNotArchived(open, { field: "accountId", noun: "account", forNew: true })).not.toThrow();
  });

  it("refuses an archived row for a new pick", () => {
    const error = failure(() => assertNotArchived(archived, { field: "categoryId", noun: "category", forNew: true }));
    expect(error.fieldErrors.categoryId).toMatch(/category is archived/);
  });
});

describe("assertCategoryMatchesKind", () => {
  it("passes for the same kind", () => {
    expect(() => assertCategoryMatchesKind({ kind: "income" }, "income")).not.toThrow();
  });

  it("names the kind that was needed", () => {
    expect(failure(() => assertCategoryMatchesKind({ kind: "income" }, "expense")).fieldErrors.categoryId).toBe(
      "Choose an expense category.",
    );
    expect(failure(() => assertCategoryMatchesKind({ kind: "expense" }, "income")).message).toBe(
      "Choose an income category.",
    );
  });
});

describe("assertSubcategoryOf / assertTopLevelCategory", () => {
  it("passes for a child of the chosen category and for a top-level category", () => {
    expect(() => assertSubcategoryOf({ parentId: "food" }, "food")).not.toThrow();
    expect(() => assertTopLevelCategory({ parentId: null })).not.toThrow();
  });

  it("refuses a child of another category, a top-level pick as a subcategory, and a child as a category", () => {
    expect(failure(() => assertSubcategoryOf({ parentId: "rent" }, "food")).fieldErrors).toHaveProperty("subcategoryId");
    expect(failure(() => assertSubcategoryOf({ parentId: null }, "food")).code).toBe("invalid");
    expect(failure(() => assertTopLevelCategory({ parentId: "food" })).fieldErrors).toHaveProperty("categoryId");
  });
});

describe("assertCategoryDepth", () => {
  it("allows a top-level parent of the same kind", () => {
    expect(() => assertCategoryDepth({ parentId: null, kind: "expense" }, "expense")).not.toThrow();
  });

  it("refuses a third level and a different kind", () => {
    expect(failure(() => assertCategoryDepth({ parentId: "x", kind: "expense" }, "expense")).fieldErrors).toHaveProperty(
      "parentId",
    );
    expect(failure(() => assertCategoryDepth({ parentId: null, kind: "income" }, "expense")).fieldErrors).toHaveProperty(
      "kind",
    );
  });
});

describe("assertNotFutureDate", () => {
  it("allows today and the past", () => {
    expect(() => assertNotFutureDate("2026-12-15", "2026-12-15")).not.toThrow();
    expect(() => assertNotFutureDate("2020-01-01", "2026-12-15")).not.toThrow();
  });

  it("refuses tomorrow, on the named field", () => {
    expect(failure(() => assertNotFutureDate("2026-12-16", "2026-12-15", "onDate")).fieldErrors).toEqual({
      onDate: "The date can't be in the future.",
    });
  });
});

describe("assertOpeningDateBeforeFirstTxn", () => {
  it("passes on or before the first transaction, or with none", () => {
    expect(() => assertOpeningDateBeforeFirstTxn("2026-01-10", "2026-01-10")).not.toThrow();
    expect(() => assertOpeningDateBeforeFirstTxn("2026-01-10", null)).not.toThrow();
    expect(() => assertOpeningDateBeforeFirstTxn(null, "2026-01-10")).not.toThrow();
  });

  it("refuses an opening date after the first transaction", () => {
    expect(failure(() => assertOpeningDateBeforeFirstTxn("2026-02-01", "2026-01-10")).fieldErrors).toHaveProperty(
      "openingDate",
    );
  });
});

describe("assertMergeCompatible", () => {
  const food = { id: "food", kind: "expense" as const, parentId: null };
  const travel = { id: "travel", kind: "expense" as const, parentId: null };

  it("allows two categories of the same kind", () => {
    expect(() => assertMergeCompatible(food, travel)).not.toThrow();
  });

  it("refuses itself, another kind and its own subcategory", () => {
    expect(failure(() => assertMergeCompatible(food, food)).fieldErrors).toHaveProperty("intoId");
    expect(failure(() => assertMergeCompatible(food, { ...travel, kind: "income" })).code).toBe("invalid");
    expect(failure(() => assertMergeCompatible(food, { id: "snacks", kind: "expense", parentId: "food" })).code).toBe(
      "invalid",
    );
  });
});

describe("assertAmountInRange", () => {
  it("accepts a positive amount up to ₹1 crore", () => {
    expect(() => assertAmountInRange("transaction", 1)).not.toThrow();
    expect(() => assertAmountInRange("transaction", 1_00_00_000_00)).not.toThrow();
    expect(() => assertAmountInRange("budget", 5000)).not.toThrow();
    expect(() => assertAmountInRange("recurring", 5000)).not.toThrow();
  });
  it("rejects zero, negatives, fractions and anything above the limit", () => {
    expect(failure(() => assertAmountInRange("transaction", 0)).code).toBe("invalid");
    expect(failure(() => assertAmountInRange("recurring", -5)).code).toBe("invalid");
    expect(failure(() => assertAmountInRange("transaction", 1.5)).fieldErrors).toHaveProperty("amountMinor");
    expect(failure(() => assertAmountInRange("budget", 1_00_00_000_01)).code).toBe("limit");
  });
  it("allows signed, non-zero adjustments", () => {
    expect(() => assertAmountInRange("adjustment", -250)).not.toThrow();
    expect(failure(() => assertAmountInRange("adjustment", 0)).code).toBe("invalid");
    expect(failure(() => assertAmountInRange("adjustment", -1_00_00_000_01)).code).toBe("limit");
  });
  it("allows an opening balance of zero or below, within the limit", () => {
    expect(() => assertAmountInRange("opening", 0)).not.toThrow();
    expect(() => assertAmountInRange("opening", -10_000)).not.toThrow();
    expect(failure(() => assertAmountInRange("opening", -1_00_00_000_01, "openingBalanceMinor")).fieldErrors).toHaveProperty("openingBalanceMinor");
  });
});
