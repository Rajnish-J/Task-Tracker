import { describe, expect, it } from "vitest";

import {
  FINANCE_DOCK_KEYS,
  FINANCE_MORE_KEYS,
  FINANCE_NAV_ITEMS,
  getFinanceNavItem,
  isFinanceNavItemActive,
} from "@/lib/finance/nav";

function activeKeys(pathname: string) {
  return FINANCE_NAV_ITEMS.filter((item) => isFinanceNavItemActive(item, pathname)).map((item) => item.key);
}

describe("isFinanceNavItemActive", () => {
  it.each([
    ["/finance", "overview"],
    ["/finance/transactions", "transactions"],
    ["/finance/months", "months"],
    ["/finance/months/2026-11", "months"],
    ["/finance/accounts/abc", "accounts"],
    ["/finance/budgets", "budgets"],
    ["/finance/recurring", "recurring"],
    ["/finance/reports", "reports"],
    ["/finance/chat/c1", "chat"],
    ["/finance/import", "import"],
    ["/finance/settings", "settings"],
    ["/finance/settings/categories", "settings"],
  ])("%s marks only %s", (pathname, key) => {
    expect(activeKeys(pathname)).toEqual([key]);
  });

  it("matches on a segment boundary", () => {
    expect(activeKeys("/finance/monthsx")).toEqual([]);
    expect(activeKeys("/finance/setup")).toEqual([]);
    expect(activeKeys("/financer")).toEqual([]);
  });

  it("is never active without a pathname", () => {
    expect(isFinanceNavItemActive(getFinanceNavItem("overview"), null)).toBe(false);
  });
});

describe("finance nav registry", () => {
  it("splits every item between the dock and the More sheet exactly once", () => {
    const all = [...FINANCE_DOCK_KEYS, ...FINANCE_MORE_KEYS].sort();
    expect(all).toEqual(FINANCE_NAV_ITEMS.map((item) => item.key).sort());
  });

  it("scopes only Overview, Transactions, Budgets and Recurring to a month", () => {
    expect(FINANCE_NAV_ITEMS.filter((item) => item.monthScoped).map((item) => item.key)).toEqual([
      "overview",
      "transactions",
      "budgets",
      "recurring",
    ]);
  });

  it("pins Import and Settings to the bottom of the rail", () => {
    expect(FINANCE_NAV_ITEMS.filter((item) => item.placement === "bottom").map((item) => item.key)).toEqual([
      "import",
      "settings",
    ]);
  });
});
