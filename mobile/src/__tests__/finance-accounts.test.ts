import { accountBody, accountFormFrom, emptyAccountForm, moveInOrder, openingImpactText, reconcilePreview, totalOf, validateAccount, validateMove, validateReconcile } from "~/lib/finance/accounts";
import type { AccountRow } from "~/lib/finance/types";

const acc = (over: Partial<AccountRow> = {}): AccountRow => ({
  id: "a1", name: "Bank", type: "bank", icon: null, color: null, openingBalanceMinor: 475_000, openingDate: "2026-08-01",
  archivedAt: null, firstActivityOn: "2026-08-10", ...over,
});

describe("finance accounts", () => {
  it("validates with the web's schema", () => {
    expect(validateAccount({ ...emptyAccountForm(), name: "Wallet" })).toEqual({});
    expect(validateAccount(emptyAccountForm()).name).toBeTruthy();
    expect(validateAccount({ ...emptyAccountForm(), name: "X", openingBalance: "abc" }).openingBalance).toBeTruthy();
  });

  it("refuses an opening date after the account's first transaction", () => {
    const f = { ...accountFormFrom(acc()), openingDate: "2026-09-01" };
    expect(validateAccount(f, acc()).openingDate).toBeTruthy();
    expect(validateAccount({ ...f, openingDate: "2026-08-05" }, acc())).toEqual({});
  });

  it("round-trips the form into the request body", () => {
    expect(accountFormFrom(acc())).toEqual({ name: "Bank", type: "bank", openingBalance: "4750", openingDate: "2026-08-01" });
    expect(accountBody(accountFormFrom(acc()), acc())).toMatchObject({ name: "Bank", openingBalance: "4750", openingDate: "2026-08-01" });
  });

  it("says what a changed opening balance does to the months", () => {
    const f = { ...accountFormFrom(acc()), openingBalance: "5000" };
    expect(openingImpactText(f, acc())).toBe("Every month from Aug 2026 onward changes by +₹250.");
    expect(openingImpactText(accountFormFrom(acc()), acc())).toBeNull();
  });

  it("refuses moving to the same or no account", () => {
    expect(validateMove("a1", "").toId).toBeTruthy();
    expect(validateMove("a1", "a2")).toEqual({});
  });

  it("reconciles: the adjustment makes the balance read the actual figure", () => {
    const v = validateReconcile("a1", "2026-12-01", "5,000", "2026-12-17");
    expect(v.errors).toEqual({});
    expect(v.actualMinor).toBe(500_000);
    expect(reconcilePreview(475_000, 500_000).difference).toBe(25_000);
    expect(reconcilePreview(500_000, 500_000).difference).toBe(0);
    expect(validateReconcile("a1", "2027-01-01", "5000", "2026-12-17").errors.onDate).toBeTruthy();
    expect(validateReconcile("a1", "2026-12-01", "x", "2026-12-17").errors.actualBalanceMinor).toBeTruthy();
  });

  it("totals every account, archived included, and reorders", () => {
    expect(totalOf({ a: 100, b: -40, c: 10 })).toBe(70);
    expect(moveInOrder(["a", "b", "c"], "a", "b")).toEqual(["b", "a", "c"]);
  });
});
