import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Transactions" };

export default function FinanceTransactionsPage() {
  return (
    <>
      <FinanceHeader title="Transactions" description="Every income, expense and transfer for the month." monthScoped />
      <FinancePagePlaceholder page="transactions" message="The transaction list with add, edit and delete arrives with spec 5." />
    </>
  );
}
