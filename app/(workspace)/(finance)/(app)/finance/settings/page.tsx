import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Settings" };

export default function FinanceSettingsPage() {
  return (
    <>
      <FinanceHeader title="Settings" description="Currency, preferences and data export." />
      <FinancePagePlaceholder page="settings" message="Finance settings and export arrive with spec 11." />
    </>
  );
}
