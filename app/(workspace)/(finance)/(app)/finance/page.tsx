import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Overview" };

export default function FinanceOverviewPage() {
  return (
    <>
      <FinanceHeader title="Overview" description="Where this month stands: what came in, what went out and what carries forward." monthScoped />
      <FinancePagePlaceholder page="overview" message="The month summary, budgets, due recurring items and recent transactions arrive with spec 4." />
    </>
  );
}
