import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { ImportHistory } from "@/components/finance/import/import-history";
import { ImportWizard } from "@/components/finance/import/import-wizard";
import { db } from "@/lib/db";
import { getImportHistory } from "@/lib/finance/import/history";
import { getFinanceUserId } from "@/lib/finance/session";

export const metadata: Metadata = { title: "Import" };

export default async function FinanceImportPage() {
  const history = await getImportHistory(db, await getFinanceUserId());

  return (
    <>
      <FinanceHeader title="Import" description="Bring in your Excel workbook and review what changes." />
      <ImportWizard />
      <ImportHistory rows={history.map(({ createdAt, ...rest }) => ({ ...rest, createdAt: createdAt.toISOString() }))} />
    </>
  );
}
