import { setupBody, starterRows, validateAccounts } from "~/lib/finance/setup";

const today = "2026-12-17";
const categories = [
  { key: "expense:food", kind: "expense" as const, name: "Food", icon: "x", subcategories: [] },
  { key: "income:salary", kind: "income" as const, name: "Salary", icon: "y", subcategories: [] },
];
const base = () => ({ mode: "fresh" as const, rows: starterRows(today), defaultId: 2, dropped: new Set<string>(), categories });

describe("finance setup", () => {
  it("starts with Bank and Cash on the first of the month", () => {
    expect(starterRows(today).map((r) => [r.name, r.openingDate])).toEqual([["Bank", "2026-12-01"], ["Cash", "2026-12-01"]]);
  });

  it("builds the body the server takes, with the default account's index and the kept categories", () => {
    const body = setupBody({ ...base(), dropped: new Set(["income:salary"]) });
    expect(body.defaultIndex).toBe(1);
    expect(body.categoryKeys).toEqual(["expense:food"]);
    expect(body.accounts[0]).toEqual({ name: "Bank", type: "bank", openingBalance: "", openingDate: "2026-12-01" });
  });

  it("accepts the starter accounts and rejects empty or duplicate names", () => {
    expect(validateAccounts(base())).toBeNull();
    expect(validateAccounts({ ...base(), rows: [] })).toMatch(/at least one account/i);
    const rows = starterRows(today).map((r) => ({ ...r, name: "Bank" }));
    expect(validateAccounts({ ...base(), rows })).toMatch(/own name/i);
    expect(validateAccounts({ ...base(), rows: starterRows(today).map((r) => ({ ...r, name: " " })) })).toBeTruthy();
  });

  it("rejects a malformed opening balance", () => {
    const rows = starterRows(today).map((r) => ({ ...r, openingBalance: "abc" }));
    expect(validateAccounts({ ...base(), rows })).toMatch(/amount/i);
  });
});
