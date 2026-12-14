import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";

export const metadata: Metadata = { title: "Categories" };

export default function FinanceCategoriesPage() {
  return (
    <>
      <FinanceHeader title="Categories" description="Income and expense categories: rename, reorder, archive." breadcrumb={{ parent: { label: "Settings", href: "/finance/settings" } }} />
      <FinancePagePlaceholder page="settings" message="Category management arrives with spec 11." />
    </>
  );
}
