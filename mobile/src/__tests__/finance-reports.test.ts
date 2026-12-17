import type { LedgerMonth } from "@/lib/finance/ledger";
import { buildChainRows } from "@/lib/finance/months";
import { buildKpis, buildMonthlyPoints } from "@/lib/finance/reports";
import { breakdownSlices, closingPoints, compact, incomePoints, savingsText } from "~/lib/finance/reports";
import type { ReportData } from "~/lib/finance/types";

const m = (month: `${number}-${string}`, opening: number, income: number, expense: number): LedgerMonth => ({
  month, opening, income, expense, transfersIn: 0, transfersOut: 0, adjustments: 0, closing: opening + income - expense, isGap: income + expense === 0, isInProgress: false,
});
const months = [m("2026-09", 0, 1_000_000, 800_000), m("2026-10", 200_000, 1_000_000, 600_000), m("2026-11", 600_000, 0, 0), m("2026-12", 600_000, 1_200_000, 900_000)];

describe("finance reports", () => {
  it("KPIs equal the months chain", () => {
    const k = buildKpis(months);
    const chain = buildChainRows(months).flatMap((r) => (r.type === "month" ? [r.summary] : []));
    expect(k.incomeMinor).toBe(chain.reduce((s, c) => s + c.income, 0));
    expect(k.spentMinor).toBe(chain.reduce((s, c) => s + c.spent, 0));
    expect(k.netMinor).toBe(k.incomeMinor - k.spentMinor);
    expect(k.balanceMinor).toBe(months[months.length - 1].closing);
    expect(k.months).toBe(4);
    expect(k.averageMonthlySpendMinor).toBe(Math.round(k.spentMinor / 4));
  });

  it("builds chart series and savings text", () => {
    const d = { points: buildMonthlyPoints(months) } as ReportData;
    expect(incomePoints(d).map((p) => p.value)).toEqual([1_000_000, 1_000_000, 0, 1_200_000]);
    expect(closingPoints(d)[3].value).toBe(months[3].closing);
    expect(savingsText(0.325)).toBe("33% saved");
    expect(savingsText(null)).toBe("No income");
    expect(compact(1_200_000)).toBe("₹12K");
  });

  it("splits spending by category and shares sum to 1", () => {
    const d = {
      categories: [{ id: "c1", parentId: null, kind: "expense", name: "Food", icon: null, archived: false }, { id: "c2", parentId: null, kind: "expense", name: "Rent", icon: null, archived: false }],
      categorySums: [
        { month: "2026-12", kind: "expense", categoryId: "c1", subcategoryId: null, amountMinor: 300_000 },
        { month: "2026-12", kind: "expense", categoryId: "c2", subcategoryId: null, amountMinor: 900_000 },
      ],
    } as unknown as ReportData;
    const b = breakdownSlices(d, "expense");
    expect(b.total).toBe(1_200_000);
    expect(b.slices[0]).toEqual({ label: "Rent", value: 900_000 });
    expect(b.rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1);
  });
});
