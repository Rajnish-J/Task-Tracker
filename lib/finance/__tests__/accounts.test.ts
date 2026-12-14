import { describe, expect, it } from "vitest";

import {
  buildAccountsOverview,
  describeOpeningImpact,
  moveInOrder,
  openingDateError,
  openingImpact,
  openingMonth,
} from "@/lib/finance/accounts";
import { buildMonthlyLedger } from "@/lib/finance/ledger";
import { accountSchema, reorderAccountsSchema, updateAccountSchema } from "@/lib/finance/schemas";

const account = (id: string, patch: Partial<Parameters<typeof buildAccountsOverview>[0][number]> = {}) => ({
  id,
  name: id,
  type: "bank",
  icon: null,
  color: null,
  openingBalanceMinor: 0,
  openingDate: null,
  archivedAt: null,
  ...patch,
});

describe("buildAccountsOverview", () => {
  const ledger = buildMonthlyLedger({
    aggregates: [
      { accountId: "bank", month: "2026-11", income: 100_00, expense: 0, transfersIn: 0, transfersOut: 0, adjustments: 0 },
      { accountId: "bank", month: "2026-12", income: 0, expense: 30_00, transfersIn: 0, transfersOut: 5_00, adjustments: 0 },
      { accountId: "cash", month: "2026-12", income: 0, expense: 0, transfersIn: 5_00, transfersOut: 0, adjustments: 0 },
    ],
    openings: [
      { accountId: "bank", openingBalanceMinor: 50_00, openingMonth: "2026-11" },
      { accountId: "cash", openingBalanceMinor: 0, openingMonth: "2026-11" },
    ],
    from: "2026-11",
    to: "2026-12",
    currentMonth: "2026-12",
  });

  it("gives each account its balance, month change and closings", () => {
    const overview = buildAccountsOverview([account("bank"), account("cash")], ledger, "bank");
    const [bank, cash] = overview.active;
    expect(bank).toMatchObject({ balance: 115_00, netChange: -35_00, closings: [150_00, 115_00], isDefault: true });
    expect(cash).toMatchObject({ balance: 5_00, netChange: 5_00, isDefault: false });
  });

  it("totals every account, so a transfer leaves the total alone", () => {
    const overview = buildAccountsOverview([account("bank"), account("cash")], ledger, null);
    expect(overview.total).toBe(120_00);
    expect(overview.totalNetChange).toBe(-30_00);
  });

  it("keeps archived accounts in the total but out of the active list", () => {
    const overview = buildAccountsOverview([account("bank"), account("cash", { archivedAt: new Date() })], ledger, null);
    expect(overview.active.map((a) => a.id)).toEqual(["bank"]);
    expect(overview.archived.map((a) => a.id)).toEqual(["cash"]);
    expect(overview.total).toBe(120_00);
  });

  it("reads an account the ledger doesn't know as zero", () => {
    const overview = buildAccountsOverview([account("new")], null, null);
    expect(overview.active[0]).toMatchObject({ balance: 0, netChange: 0, closings: [] });
    expect(overview.total).toBe(0);
  });

  it("falls back to 'other' for an unknown type", () => {
    expect(buildAccountsOverview([account("x", { type: "mystery" })], null, null).active[0].type).toBe("other");
  });
});

describe("moveInOrder", () => {
  it("moves the dragged id to the target's place", () => {
    expect(moveInOrder(["a", "b", "c"], "a", "c")).toEqual(["b", "c", "a"]);
    expect(moveInOrder(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
  });
  it("leaves the order alone for unknown or equal ids", () => {
    expect(moveInOrder(["a", "b"], "a", "a")).toEqual(["a", "b"]);
    expect(moveInOrder(["a", "b"], "a", "z")).toEqual(["a", "b"]);
  });
});

describe("accountSchema", () => {
  const valid = { name: "  Bank ", type: "bank", openingBalance: "4,750" };

  it("trims the name and turns the opening balance into paise", () => {
    const parsed = accountSchema.parse(valid);
    expect(parsed).toMatchObject({ name: "Bank", type: "bank", openingBalanceMinor: 475_000, openingDate: null, icon: null });
  });

  it("allows a negative opening balance and an empty one", () => {
    expect(accountSchema.parse({ ...valid, openingBalance: "-1,200" }).openingBalanceMinor).toBe(-120_000);
    expect(accountSchema.parse({ ...valid, openingBalance: "" }).openingBalanceMinor).toBe(0);
    expect(accountSchema.parse({ name: "Cash", type: "cash" }).openingBalanceMinor).toBe(0);
  });

  it("rejects bad names, types, colours and balances with a message per field", () => {
    const error = (input: object) => {
      const result = accountSchema.safeParse(input);
      return result.success ? null : result.error.issues[0].message;
    };
    expect(error({ ...valid, name: "   " })).toBe("Enter a name.");
    expect(error({ ...valid, name: "x".repeat(61) })).toMatch(/under 60/);
    expect(error({ ...valid, name: "🏦" })).toMatch(/letters or numbers/);
    expect(error({ ...valid, type: "vault" })).toBe("Choose an account type.");
    expect(error({ ...valid, color: "blue" })).toBe("Choose a valid colour.");
    expect(error({ ...valid, openingBalance: "abc" })).toMatch(/amount/);
    expect(error({ ...valid, openingBalance: "2,00,00,000" })).toMatch(/₹1 crore/);
    expect(error({ ...valid, openingDate: "2026-13-40" })).toBe("Choose a valid date.");
  });

  it("treats an empty opening date as 'from the first transaction'", () => {
    expect(accountSchema.parse({ ...valid, openingDate: "" }).openingDate).toBeNull();
    expect(accountSchema.parse({ ...valid, openingDate: "2026-08-01" }).openingDate).toBe("2026-08-01");
  });

  it("update needs a well-formed id", () => {
    expect(updateAccountSchema.safeParse({ ...valid, id: "abc123" }).success).toBe(true);
    expect(updateAccountSchema.safeParse({ ...valid, id: "../x" }).success).toBe(false);
  });
});

describe("reorderAccountsSchema", () => {
  it("needs unique ids", () => {
    expect(reorderAccountsSchema.safeParse({ orderedIds: ["a1", "b2"] }).success).toBe(true);
    expect(reorderAccountsSchema.safeParse({ orderedIds: ["a1", "a1"] }).success).toBe(false);
    expect(reorderAccountsSchema.safeParse({ orderedIds: [] }).success).toBe(false);
  });
});

describe("openingDateError", () => {
  it("allows a date on or before the first transaction, or none", () => {
    expect(openingDateError("2026-08-01", "2026-08-10")).toBeNull();
    expect(openingDateError("2026-08-10", "2026-08-10")).toBeNull();
    expect(openingDateError(null, "2026-08-10")).toBeNull();
    expect(openingDateError("2026-08-01", null)).toBeNull();
  });
  it("names the first transaction's date when the opening date is after it", () => {
    expect(openingDateError("2026-09-01", "2026-08-10")).toBe(
      "Choose a date on or before Aug 10, 2026, the account's first transaction.",
    );
  });
});

describe("openingMonth", () => {
  it("uses the opening date, else the first transaction, else nothing", () => {
    expect(openingMonth("2026-08-01", "2026-09-10")).toBe("2026-08");
    expect(openingMonth(null, "2026-09-10")).toBe("2026-09");
    expect(openingMonth(null, null)).toBeNull();
  });
});

describe("openingImpact", () => {
  it("moves every month from the opening month by the change in balance", () => {
    const segments = openingImpact(
      { balanceMinor: 0, month: "2026-08" },
      { balanceMinor: 4_750_00, month: "2026-08" },
    );
    expect(segments).toEqual([{ from: "2026-08", to: null, deltaMinor: 4_750_00 }]);
    expect(describeOpeningImpact(segments)).toBe("Every month from Aug 2026 onward changes by +₹4,750.");
  });

  it("is a decrease when the balance falls", () => {
    const segments = openingImpact({ balanceMinor: 5_000_00, month: "2026-08" }, { balanceMinor: 4_000_00, month: "2026-08" });
    expect(describeOpeningImpact(segments)).toBe("Every month from Aug 2026 onward changes by −₹1,000.");
  });

  it("says nothing when nothing moves", () => {
    expect(openingImpact({ balanceMinor: 100, month: "2026-08" }, { balanceMinor: 100, month: "2026-08" })).toEqual([]);
    expect(describeOpeningImpact([])).toBeNull();
    expect(openingImpact({ balanceMinor: 0, month: null }, { balanceMinor: 500, month: null })).toEqual([]);
  });

  it("splits when the opening date moves later: the gap months lose the whole balance", () => {
    const segments = openingImpact({ balanceMinor: 1_000_00, month: "2026-08" }, { balanceMinor: 1_000_00, month: "2026-10" });
    expect(segments).toEqual([{ from: "2026-08", to: "2026-09", deltaMinor: -1_000_00 }]);
    expect(describeOpeningImpact(segments)).toBe("Aug 2026 to Sep 2026 changes by −₹1,000.");
  });

  it("splits when the date moves earlier and the balance changes too", () => {
    const segments = openingImpact({ balanceMinor: 1_000_00, month: "2026-10" }, { balanceMinor: 1_500_00, month: "2026-08" });
    expect(segments).toEqual([
      { from: "2026-08", to: "2026-09", deltaMinor: 1_500_00 },
      { from: "2026-10", to: null, deltaMinor: 500_00 },
    ]);
  });

  it("a brand-new account starts counting from its month", () => {
    const segments = openingImpact({ balanceMinor: 0, month: null }, { balanceMinor: 250_00, month: "2026-12" });
    expect(describeOpeningImpact(segments)).toBe("Every month from Dec 2026 onward changes by +₹250.");
  });
});
