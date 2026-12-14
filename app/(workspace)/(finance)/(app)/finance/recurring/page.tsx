import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Recurring" };

export default function FinanceRecurringPage() {
  return (
    <>
      <FinanceHeader title="Recurring" description="Salary, rent, EMIs and subscriptions, and what is due this month." monthScoped />
      <FinancePagePlaceholder page="recurring" message="Recurring rules and the due list arrive with spec 9." />
    </>
  );
}
