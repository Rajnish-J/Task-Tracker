import type { LedgerMonth } from "@/lib/finance/ledger";
import { buildChainRows, buildStatement, groupChainByYear } from "@/lib/finance/months";

const m = (month: `${number}-${string}`, opening: number, income: number, expense: number, isGap = false): LedgerMonth => ({
  month, opening, income, expense, transfersIn: 0, transfersOut: 0, adjustments: 0, closing: opening + income - expense, isGap, isInProgress: false,
});

describe("months chain", () => {
  it("links each month's remaining into the next month's carried forward (the 10k / 8k example)", () => {
    // October: 10,000 in, 8,000 out → 2,000 remains and opens November.
    const oct = m("2026-10", 0, 1_000_000, 800_000);
    const nov = m("2026-11", oct.closing, 0, 0, true);
    const dec = m("2026-12", nov.closing, 500_000, 100_000);
    const rows = buildChainRows([oct, nov, dec]);
    expect(rows.map((r) => r.type)).toEqual(["month", "gap", "month"]); // newest first
    const [newest, gap, oldest] = rows;
    expect(newest.type === "month" && newest.summary.carriedForward).toBe(200_000);
    expect(gap.type === "gap" && gap.carried).toBe(200_000);
    expect(oldest.type === "month" && oldest.summary.remaining).toBe(200_000);
    expect(groupChainByYear(rows)[0]).toMatchObject({ year: 2026, incomeMinor: 1_500_000, spentMinor: 900_000, netMinor: 600_000 });
  });
});

describe("month statement", () => {
  const tx = (id: string, kind: "income" | "expense", amountMinor: number, occurredOn: string) =>
    ({ id, kind, amountMinor, occurredOn, accountId: "a", toAccountId: null, categoryId: "c", categoryName: "Food", categoryIcon: null });

  it("balances: opening + income − spent = closing, and the running balance ends at the opening", () => {
    const rows = [tx("3", "expense", 300_000, "2026-11-20"), tx("2", "expense", 500_000, "2026-11-10"), tx("1", "income", 1_000_000, "2026-11-01")];
    const s = buildStatement(200_000, rows, null);
    expect(s.closing).toBe(200_000 + 1_000_000 - 800_000);
    expect(s.days.map((d) => d.date)).toEqual(["2026-11-20", "2026-11-10", "2026-11-01"]);
    expect(s.days[0].items[0].balanceAfter).toBe(s.closing);
    expect(s.days[2].items[0].balanceAfter - 1_000_000).toBe(200_000);
    expect(s.categories[0]).toMatchObject({ name: "Food", spentMinor: 800_000, sharePct: 100 });
  });
});
