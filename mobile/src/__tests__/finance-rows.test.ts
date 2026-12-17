import { amountText, rowIcon, rowLabel, rowSubtitle } from "~/lib/finance/rows";
import type { TransactionListItem } from "~/lib/finance/types";

const row = (over: Partial<TransactionListItem>): TransactionListItem => ({
  id: "1", kind: "expense", amountMinor: 12_500, occurredOn: "2026-11-28", description: null,
  accountName: "Bank", toAccountName: null, categoryName: "Food", categoryIcon: "🍜", ...over,
});

describe("finance rows", () => {
  it("signs amounts like the web", () => {
    expect(amountText(row({}))).toBe("−₹125");
    expect(amountText(row({ kind: "income" }))).toBe("+₹125");
    expect(amountText(row({ kind: "transfer" }))).toBe("₹125");
    expect(amountText(row({ kind: "adjustment", amountMinor: -500 }))).toBe("−₹5");
  });

  it("labels rows", () => {
    expect(rowLabel(row({ description: "Lunch" }))).toBe("Lunch");
    expect(rowLabel(row({ kind: "transfer", toAccountName: "Cash" }))).toBe("Transfer to Cash");
    expect(rowLabel(row({ kind: "adjustment" }))).toBe("Balance adjustment");
    expect(rowLabel(row({}))).toBe("Food");
  });

  it("shows date, accounts and an icon", () => {
    expect(rowSubtitle(row({}))).toBe("28 Nov · Bank");
    expect(rowSubtitle(row({ kind: "transfer", toAccountName: "Cash" }))).toBe("28 Nov · Bank → Cash");
    expect(rowIcon(row({}))).toBe("🍜");
    expect(rowIcon(row({ categoryIcon: null }))).toBe("F");
  });
});
