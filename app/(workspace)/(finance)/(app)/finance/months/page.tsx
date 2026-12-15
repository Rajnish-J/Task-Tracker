import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { MonthChain } from "@/components/finance/months/month-chain";
import { MonthsAccountFilter } from "@/components/finance/months/months-account-filter";
import { getFinanceAccounts, getLedgerStart, getVisibleLedger } from "@/lib/finance/data";
import { currentMonth } from "@/lib/finance/month";
import { buildChainRows, chainHasAdjustments, groupChainByYear, resolveAccountParam } from "@/lib/finance/months";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Months" };

// The carry-forward chain (spec 6 FT-MONTH-01): every month from the start of
// history to the current one, newest first, from the shared ledger. `?account=`
// narrows it to one account's chain.
export default async function FinanceMonthsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const today = await getFinanceToday();
  const params = await searchParams;
  const [accounts, start] = await Promise.all([getFinanceAccounts(), getLedgerStart()]);
  const { accountId, fellBack } = resolveAccountParam(
    params.account,
    accounts.map((account) => ({ id: account.id, archived: account.archivedAt !== null })),
  );

  const visible = start
    ? await getVisibleLedger({ from: start, to: currentMonth(today), accountIds: accountId ? [accountId] : undefined }, today)
    : null;
  const rows = visible ? buildChainRows(visible.ledger.total) : [];

  return (
    <>
      <FinanceHeader
        title="Months"
        description="The carry-forward chain: each month's remaining balance becomes the next month's carried forward."
        actions={
          <MonthsAccountFilter
            accounts={accounts.filter((account) => account.archivedAt === null).map((a) => ({ id: a.id, name: a.name }))}
            value={accountId}
          />
        }
      />
      <div className="flex flex-col gap-4">
        {fellBack ? (
          <p role="status" className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
            That account isn&apos;t available, so all accounts are shown.
          </p>
        ) : null}
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-14 text-center">
            <p className="font-medium">No months yet</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              Add a transaction and the chain starts with its month.
            </p>
          </div>
        ) : (
          <MonthChain groups={groupChainByYear(rows)} showAdjustments={chainHasAdjustments(rows)} account={accountId} />
        )}
      </div>
    </>
  );
}
