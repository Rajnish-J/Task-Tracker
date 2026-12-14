import { describe, expect, it } from "vitest";

import {
  addMonths,
  buildFinanceHref,
  currentMonth,
  formatMonth,
  isMonthKey,
  isSelectableMonth,
  monthBounds,
  parseFinanceMonth,
  type MonthKey,
} from "@/lib/finance/month";

const TODAY = "2026-11-14";

describe("isMonthKey", () => {
  it.each(["2026-01", "2026-12", "1970-06"])("accepts %s", (raw) => {
    expect(isMonthKey(raw)).toBe(true);
  });

  it.each(["2026-13", "2026-00", "2026-1", "26-11", "abc", "", "2026-11-01", "1969-12", null, 202611])(
    "rejects %s",
    (raw) => {
      expect(isMonthKey(raw)).toBe(false);
    },
  );
});

describe("parseFinanceMonth", () => {
  it("defaults to the current month", () => {
    expect(parseFinanceMonth(null, TODAY)).toEqual({ month: "2026-11", canonical: true });
    expect(parseFinanceMonth(undefined, TODAY)).toEqual({ month: "2026-11", canonical: true });
    expect(parseFinanceMonth([], TODAY)).toEqual({ month: "2026-11", canonical: true });
  });

  it("keeps a valid past or current month", () => {
    expect(parseFinanceMonth("2026-09", TODAY)).toEqual({ month: "2026-09", canonical: true });
    expect(parseFinanceMonth("2026-11", TODAY)).toEqual({ month: "2026-11", canonical: true });
  });

  it("falls back to the current month for invalid, future or repeated values", () => {
    for (const raw of ["2026-13", "abc", "2026-12", "2030-01", ["2026-09", "2026-10"]]) {
      expect(parseFinanceMonth(raw, TODAY)).toEqual({ month: "2026-11", canonical: false });
    }
  });
});

describe("month arithmetic", () => {
  it("adds and subtracts across years", () => {
    expect(addMonths("2026-11", 1)).toBe("2026-12");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-03", -15)).toBe("2024-12");
    expect(addMonths("2026-03", 0)).toBe("2026-03");
  });

  it("gives inclusive month bounds, including leap Februaries", () => {
    expect(monthBounds("2026-11")).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(monthBounds("2026-02")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(monthBounds("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(monthBounds("2026-12")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });

  it("formats as short month and year", () => {
    expect(formatMonth("2026-11")).toBe("Nov 2026");
    expect(formatMonth("2027-01")).toBe("Jan 2027");
  });

  it("derives the current month from today", () => {
    expect(currentMonth(TODAY)).toBe("2026-11");
    expect(isSelectableMonth("2026-11", TODAY)).toBe(true);
    expect(isSelectableMonth("2026-12" as MonthKey, TODAY)).toBe(false);
  });
});

describe("buildFinanceHref", () => {
  it("sets a past month", () => {
    expect(buildFinanceHref("/finance", null, { month: "2026-09" }, TODAY)).toBe("/finance?month=2026-09");
  });

  it("drops the month when it is the current month", () => {
    expect(buildFinanceHref("/finance", "month=2026-09", { month: "2026-11" }, TODAY)).toBe("/finance");
  });

  it("keeps unrelated params when the month changes", () => {
    expect(buildFinanceHref("/finance/transactions", "add=expense&q=rent&month=2026-09", { month: "2026-08" }, TODAY)).toBe(
      "/finance/transactions?add=expense&q=rent&month=2026-08",
    );
  });

  it("removes invalid, future and repeated months", () => {
    expect(buildFinanceHref("/finance", "month=2026-13&add=income", {}, TODAY)).toBe("/finance?add=income");
    expect(buildFinanceHref("/finance", "month=abc", {}, TODAY)).toBe("/finance");
    expect(buildFinanceHref("/finance", "month=2027-01", {}, TODAY)).toBe("/finance");
    expect(buildFinanceHref("/finance", "month=2026-09&month=2026-10", {}, TODAY)).toBe("/finance");
  });

  it("deletes a param patched to null", () => {
    expect(buildFinanceHref("/finance", "month=2026-09&add=expense", { add: null }, TODAY)).toBe("/finance?month=2026-09");
  });
});
