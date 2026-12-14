import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";
import { getFinanceAccount } from "@/lib/finance/data";

type Params = Promise<{ accountId: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { accountId } = await params;
  const account = await getFinanceAccount(accountId);
  return { title: account?.name ?? "Account" };
}

// One account's detail (spec 7). Only the signed-in user's own accounts
// resolve; an unknown or foreign id is a 404, so ids can't be probed.
export default async function FinanceAccountDetailPage({ params }: { params: Params }) {
  const { accountId } = await params;
  const account = await getFinanceAccount(accountId);
  if (!account) notFound();

  return (
    <>
      <FinanceHeader
        title={account.name}
        description="Balance, history and transfers for this account."
        breadcrumb={{ parent: { label: "Accounts", href: "/finance/accounts" } }}
      />
      <FinancePagePlaceholder page="accounts" message="The account detail page arrives with spec 7." />
    </>
  );
}
