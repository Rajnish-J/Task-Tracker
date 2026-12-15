import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { ImportWizard } from "@/components/finance/import/import-wizard";

export const metadata: Metadata = { title: "Import" };

export default function FinanceImportPage() {
  return (
    <>
      <FinanceHeader title="Import" description="Bring in your Excel workbook and review what changes." />
      <ImportWizard />
    </>
  );
}
