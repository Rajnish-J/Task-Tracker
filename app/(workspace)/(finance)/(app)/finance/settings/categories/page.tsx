import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { CategoryManager } from "@/components/finance/settings/category-manager";
import { db } from "@/lib/db";
import { getCategoryNodes } from "@/lib/finance/category-queries";
import { getFinanceUserId } from "@/lib/finance/session";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Categories" };

export default async function FinanceCategoriesPage() {
  const userId = await getFinanceUserId();
  const today = await getFinanceToday();
  const nodes = await getCategoryNodes(db, userId, `${today.slice(0, 4)}-01-01`);

  return (
    <>
      <FinanceHeader
        title="Categories"
        description="Add, rename and tidy your income and expense categories."
        breadcrumb={{ parent: { label: "Settings", href: "/finance/settings" } }}
      />
      <CategoryManager nodes={nodes} />
    </>
  );
}
