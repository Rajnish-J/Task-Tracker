import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Budgets" };

export default function FinanceBudgetsPage() {
  return (
    <>
      <FinanceHeader title="Budgets" description="Monthly limits per category against what you actually spent." monthScoped />
      <FinancePagePlaceholder page="budgets" message="Budget vs actual arrives with spec 8." />
    </>
  );
}
