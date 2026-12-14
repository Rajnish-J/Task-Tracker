import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Import" };

export default function FinanceImportPage() {
  return (
    <>
      <FinanceHeader title="Import" description="Bring in your Excel workbook and review what changes." />
      <FinancePagePlaceholder page="import" message="The Excel import wizard and import history arrive with spec 12." />
    </>
  );
}
