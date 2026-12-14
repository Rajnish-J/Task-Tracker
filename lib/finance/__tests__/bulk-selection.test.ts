import { describe, expect, it } from "vitest";

import { bulkCategoryKind, BULK_CONFIRM_ABOVE, needsDeleteConfirm, selectionRange } from "@/lib/finance/bulk-selection";

const ids = ["a", "b", "c", "d", "e"];

describe("selectionRange", () => {
  it("is inclusive and works in both directions", () => {
    expect(selectionRange(ids, "b", "d")).toEqual(["b", "c", "d"]);
    expect(selectionRange(ids, "d", "b")).toEqual(["b", "c", "d"]);
    expect(selectionRange(ids, "c", "c")).toEqual(["c"]);
  });

  it("falls back to the clicked row without an anchor, and to nothing for an unknown one", () => {
    expect(selectionRange(ids, null, "c")).toEqual(["c"]);
    expect(selectionRange(ids, "gone", "c")).toEqual(["c"]);
    expect(selectionRange(ids, "a", "gone")).toEqual([]);
  });
});

describe("bulkCategoryKind", () => {
  it("needs one kind of category-bearing row", () => {
    expect(bulkCategoryKind(["expense", "expense"])).toBe("expense");
    expect(bulkCategoryKind(["income"])).toBe("income");
    expect(bulkCategoryKind(["expense", "income"])).toBeNull();
    expect(bulkCategoryKind(["expense", "transfer"])).toBeNull();
    expect(bulkCategoryKind(["adjustment"])).toBeNull();
    expect(bulkCategoryKind([])).toBeNull();
  });
});

describe("needsDeleteConfirm", () => {
  it("asks above ten rows", () => {
    expect(needsDeleteConfirm(BULK_CONFIRM_ABOVE)).toBe(false);
    expect(needsDeleteConfirm(BULK_CONFIRM_ABOVE + 1)).toBe(true);
  });
});
