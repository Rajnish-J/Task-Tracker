import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Months" };

export default function FinanceMonthsPage() {
  return (
    <>
      <FinanceHeader title="Months" description="The carry-forward chain: each month's opening, in, out and closing balance." />
      <FinancePagePlaceholder page="months" message="The month-by-month chain and its range controls arrive with spec 6." />
    </>
  );
}
