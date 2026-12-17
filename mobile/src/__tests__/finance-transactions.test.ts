import { carryForwardImpact } from "@/lib/finance/transaction-form";
import { activeFilterCount, dayHeading, filterQuery, formBody, formFromRow, validateBulk, validateForm, withDayHeaders } from "~/lib/finance/transactions";
import type { TransactionRow } from "~/lib/finance/types";

const full = (over: Partial<TransactionRow> = {}): TransactionRow => ({
  id: "1", kind: "expense", amountMinor: 18_050, occurredOn: "2026-11-28", description: "Lunch", accountId: "a1", accountName: "Bank",
  toAccountId: null, toAccountName: null, categoryId: "c1", categoryName: "Food", categoryIcon: "🍜", subcategoryId: null, subcategoryName: null,
  imported: false, recurring: false, ...over,
});

describe("finance transactions", () => {
  it("builds the web's query string for filters", () => {
    const f = { month: "2026-11" as const, allTime: false, kinds: ["expense" as const], accountIds: ["a1", "a2"], categoryIds: [], q: " tea " };
    expect(filterQuery(f)).toEqual({ month: "2026-11", kind: "expense", account: "a1,a2", q: "tea" });
    expect(filterQuery({ ...f, allTime: true })).toMatchObject({ range: "all" });
    expect(activeFilterCount(f)).toBe(4);
  });

  it("groups rows by day with income and spent per day", () => {
    const items = withDayHeaders([full({ id: "1" }), full({ id: "2", kind: "income", amountMinor: 1000 }), full({ id: "3", occurredOn: "2026-11-27" })]);
    expect(items.map((i) => i.type)).toEqual(["day", "row", "row", "day", "row"]);
    expect(items[0]).toMatchObject({ date: "2026-11-28", incomeMinor: 1000, spentMinor: 18_050 });
    expect(dayHeading("2026-11-28")).toBe("Sat 28 Nov");
  });

  it("turns a row into form values and a request body", () => {
    const f = formFromRow(full());
    expect(f).toMatchObject({ amount: "180.50", kind: "expense", categoryId: "c1" });
    expect(formBody(f)).toEqual({ kind: "expense", amount: "180.50", occurredOn: "2026-11-28", accountId: "a1", description: "Lunch", categoryId: "c1" });
    expect(formBody({ ...f, kind: "transfer", toAccountId: "a2" })).not.toHaveProperty("categoryId");
    expect(formFromRow(full(), "2026-12-17").occurredOn).toBe("2026-12-17");
  });

  it("validates with the web's schema", () => {
    const today = "2026-12-17";
    const ok = formFromRow(full());
    expect(validateForm(ok, today)).toEqual({});
    expect(validateForm({ ...ok, amount: "" }, today).amount).toBeTruthy();
    expect(validateForm({ ...ok, occurredOn: "2027-01-01" }, today).occurredOn).toBeTruthy();
    expect(validateForm({ ...ok, kind: "transfer", toAccountId: "a1" }, today).toAccountId).toMatch(/two different/);
    expect(validateBulk(["1"], {})).not.toEqual({});
  });

  it("explains the carry-forward impact of the 10k / 8k example", () => {
    // A 2k expense in October that was entered as 0 changes November's opening by −2,000.
    const impact = carryForwardImpact(
      { occurredOn: "2026-10-05", kind: "expense", amountMinor: 0 }, { occurredOn: "2026-10-05", kind: "expense", amountMinor: 200_000 }, "2026-12-17",
    );
    expect(impact).toMatchObject({ month: "2026-11", deltaMinor: -200_000, laterMonths: true });
  });
});
