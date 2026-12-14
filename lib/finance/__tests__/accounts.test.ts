import { describe, expect, it } from "vitest";

import { buildAccountsOverview, moveInOrder } from "@/lib/finance/accounts";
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
