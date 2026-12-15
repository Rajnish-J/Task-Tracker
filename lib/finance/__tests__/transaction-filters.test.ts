import { describe, expect, it } from "vitest";

import {
  decodeCursor,
  encodeCursor,
  escapeLike,
  groupByDay,
  hasActiveFilters,
  joinParam,
  parseTransactionFilters,
} from "@/lib/finance/transaction-filters";

const TODAY = "2026-12-14";

describe("parseTransactionFilters", () => {
  it("defaults to the current month with nothing filtered", () => {
    const filters = parseTransactionFilters({}, TODAY);
    expect(filters).toMatchObject({
      month: "2026-12",
      from: "2026-12-01",
      to: "2026-12-31",
      isCustomRange: false,
      kinds: [],
      accountIds: [],
      categoryIds: [],
      q: "",
    });
    expect(hasActiveFilters(filters)).toBe(false);
  });

  it("uses ?month=", () => {
    expect(parseTransactionFilters({ month: "2026-05" }, TODAY)).toMatchObject({ from: "2026-05-01", to: "2026-05-31" });
  });

  it("a custom range replaces the month, but only when both ends are valid and in order", () => {
    expect(parseTransactionFilters({ from: "2026-05-10", to: "2026-06-02" }, TODAY)).toMatchObject({
      from: "2026-05-10",
      to: "2026-06-02",
      isCustomRange: true,
    });
    for (const bad of [{ from: "2026-05-10" }, { from: "2026-06-02", to: "2026-05-10" }, { from: "x", to: "y" }]) {
      expect(parseTransactionFilters(bad, TODAY).isCustomRange).toBe(false);
    }
  });

  it("?range=all spans every date; a valid custom range wins; other values are ignored", () => {
    expect(parseTransactionFilters({ range: "all" }, TODAY)).toMatchObject({
      from: "1900-01-01",
      to: "9999-12-31",
      isAllTime: true,
      isCustomRange: false,
      month: "2026-12",
    });
    expect(parseTransactionFilters({ range: "all", from: "2026-05-10", to: "2026-06-02" }, TODAY)).toMatchObject({
      from: "2026-05-10",
      to: "2026-06-02",
      isAllTime: false,
      isCustomRange: true,
    });
    expect(parseTransactionFilters({ range: "everything" }, TODAY)).toMatchObject({ from: "2026-12-01", isAllTime: false });
    expect(parseTransactionFilters({}, TODAY).isAllTime).toBe(false);
  });

  it("reads comma-joined or repeated lists, keeping only valid values", () => {
    const filters = parseTransactionFilters(
      { kind: "expense,gift,income", account: ["abc1", "bad id!"], category: "c1,c1,c2" },
      TODAY,
    );
    expect(filters.kinds).toEqual(["expense", "income"]);
    expect(filters.accountIds).toEqual(["abc1"]);
    expect(filters.categoryIds).toEqual(["c1", "c2"]);
    expect(hasActiveFilters(filters)).toBe(true);
  });

  it("trims and caps the search", () => {
    expect(parseTransactionFilters({ q: "  egg  " }, TODAY).q).toBe("egg");
    expect(parseTransactionFilters({ q: "x".repeat(500) }, TODAY).q).toHaveLength(100);
  });
});

describe("escapeLike", () => {
  it("makes % _ and \\ match themselves", () => {
    expect(escapeLike("100%_off\\")).toBe("100\\%\\_off\\\\");
    expect(escapeLike("plain")).toBe("plain");
  });
});

describe("joinParam", () => {
  it("joins, or removes the param when empty", () => {
    expect(joinParam(["a", "b"])).toBe("a,b");
    expect(joinParam([])).toBeNull();
  });
});

describe("groupByDay", () => {
  it("groups consecutive rows by day with income and spent subtotals", () => {
    const groups = groupByDay([
      { occurredOn: "2026-12-10", kind: "expense" as const, amountMinor: 100 },
      { occurredOn: "2026-12-10", kind: "income" as const, amountMinor: 500 },
      { occurredOn: "2026-12-10", kind: "transfer" as const, amountMinor: 900 },
      { occurredOn: "2026-12-09", kind: "expense" as const, amountMinor: 40 },
    ]);
    expect(groups.map((g) => [g.date, g.items.length, g.incomeMinor, g.spentMinor])).toEqual([
      ["2026-12-10", 3, 500, 100],
      ["2026-12-09", 1, 0, 40],
    ]);
  });

  it("is empty for no rows", () => {
    expect(groupByDay([])).toEqual([]);
  });
});

describe("cursor", () => {
  const cursor = { on: "2026-12-10", at: null, created: "2026-12-10 08:00:00.123456", id: "t1" };

  it("round-trips", () => {
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    const withTime = { ...cursor, at: "2026-12-10 08:30:00+00" };
    expect(decodeCursor(encodeCursor(withTime))).toEqual(withTime);
  });

  it("rejects anything else", () => {
    for (const bad of [undefined, null, "", "###", "x".repeat(600), Buffer.from("{}").toString("base64url")]) {
      expect(decodeCursor(bad)).toBeNull();
    }
    expect(decodeCursor(Buffer.from(JSON.stringify({ ...cursor, on: "nope" })).toString("base64url"))).toBeNull();
  });
});
