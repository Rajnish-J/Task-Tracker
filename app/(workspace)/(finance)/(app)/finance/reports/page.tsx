import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Reports" };

export default function FinanceReportsPage() {
  return (
    <>
      <FinanceHeader title="Reports" description="Trends, category breakdowns and month comparisons." />
      <FinancePagePlaceholder page="reports" message="Charts and their range controls arrive with spec 10." />
    </>
  );
}
