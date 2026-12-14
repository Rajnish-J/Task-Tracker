import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Accounts" };

export default function FinanceAccountsPage() {
  return (
    <>
      <FinanceHeader title="Accounts" description="Balances for every bank account, card and wallet." />
      <FinancePagePlaceholder page="accounts" message="Accounts, balances and transfers arrive with spec 7." />
    </>
  );
}
