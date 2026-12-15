import type { Metadata } from "next";

import { BudgetTable } from "@/components/finance/budgets/budget-table";
import { FinanceHeader } from "@/components/finance/finance-header";
import { getBudgetsView } from "@/lib/finance/data";
import { parseFinanceMonth } from "@/lib/finance/month";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Budgets" };

// Budget vs actual for `?month=` (spec 8 FT-BUDGET-02). The numbers come from
// the same resolver as the Overview widget, so the totals match it.
export default async function FinanceBudgetsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = await getFinanceToday();
  const { month } = parseFinanceMonth((await searchParams).month, today);
  const view = await getBudgetsView(month, today);

  return (
    <>
      <FinanceHeader title="Budgets" description="Monthly limits per category against what you actually spent." monthScoped />
      <BudgetTable view={view} today={today} />
    </>
  );
}
