import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { RulesTable } from "@/components/finance/recurring/rules-table";
import { getRuleRows } from "@/lib/finance/data";

export const metadata: Metadata = { title: "Recurring" };

// The recurring rules (spec 9 FT-RECUR-01). The due list and suggestions
// arrive with FT-RECUR-03 and FT-RECUR-04.
export default async function FinanceRecurringPage() {
  const rules = await getRuleRows();

  return (
    <>
      <FinanceHeader title="Recurring" description="Salary, rent, EMIs and subscriptions, and what is due this month." monthScoped />
      <RulesTable rules={rules} />
    </>
  );
}
