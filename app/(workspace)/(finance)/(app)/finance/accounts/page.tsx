import type { Metadata } from "next";

import { AccountsGrid } from "@/components/finance/accounts/accounts-grid";
import { FinanceHeader } from "@/components/finance/finance-header";
import {
  getAccountFirstActivity,
  getFinanceAccounts,
  getFinanceSettings,
  getLedgerStart,
  getVisibleLedger,
} from "@/lib/finance/data";
import { buildAccountsOverview } from "@/lib/finance/accounts";
import { currentMonth } from "@/lib/finance/month";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Accounts" };

// Every account with its balance, this month's change and a sparkline of the
// last six closings (spec 7 FT-ACCT-01). Balances come from the shared ledger,
// so the total equals the Overview hero's Remaining for the current month.
export default async function FinanceAccountsPage() {
  const today = await getFinanceToday();
  const month = currentMonth(today);
  const [accounts, settings, start, firstActivity] = await Promise.all([
    getFinanceAccounts(),
    getFinanceSettings(),
    getLedgerStart(),
    getAccountFirstActivity(),
  ]);
  const visible = start ? await getVisibleLedger({ from: start, to: month }, today) : null;
  const overview = buildAccountsOverview(accounts, visible?.ledger ?? null, settings?.defaultAccountId ?? null, firstActivity);

  return (
    <>
      <FinanceHeader title="Accounts" description="Balances for every bank account, card and wallet." showAdd={false} />
      <AccountsGrid
        accounts={overview.active}
        archived={overview.archived}
        total={overview.total}
        totalNetChange={overview.totalNetChange}
        today={today}
      />
    </>
  );
}
