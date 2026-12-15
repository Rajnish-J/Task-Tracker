import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AccountBalanceChart } from "@/components/finance/accounts/account-balance-chart";
import { AccountDetailActions } from "@/components/finance/accounts/account-detail-actions";
import { UnarchiveButton } from "@/components/finance/accounts/unarchive-button";
import { AccountIcon } from "@/components/finance/accounts/account-icon";
import { FinanceHeader } from "@/components/finance/finance-header";
import { MonthChain } from "@/components/finance/months/month-chain";
import { TransactionsTable } from "@/components/finance/transactions-table";
import { Badge } from "@/components/ui/badge";
import { buildAccountsOverview, openingMonth } from "@/lib/finance/accounts";
import { ACCOUNT_TYPE_LABELS } from "@/lib/finance/constants";
import {
  getAccountFirstActivity,
  getFinanceAccount,
  getFinanceAccounts,
  getFinanceSettings,
  getLedgerStart,
  getTransactionsPage,
  getVisibleLedger,
} from "@/lib/finance/data";
import { formatMoney } from "@/lib/finance/money";
import { addMonths, compareMonths, currentMonth, formatMonth } from "@/lib/finance/month";
import { buildChainRows, chainHasAdjustments, groupChainByYear } from "@/lib/finance/months";
import { parseTransactionFilters, searchFromParams } from "@/lib/finance/transaction-filters";
import { getFinanceToday } from "@/lib/finance/today";
import { cn } from "@/lib/utils";

type Params = Promise<{ accountId: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { accountId } = await params;
  const account = await getFinanceAccount(accountId);
  return { title: account?.name ?? "Account" };
}

const CHART_MONTHS = 12;

// One account's detail (spec 7 FT-ACCT-04). Only the signed-in user's own
// accounts resolve; an unknown or foreign id is a 404, so ids can't be probed.
export default async function FinanceAccountDetailPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { accountId } = await params;
  const query = await searchParams;
  const [account, today] = await Promise.all([getFinanceAccount(accountId), getFinanceToday()]);
  if (!account) notFound();

  const thisMonth = currentMonth(today);
  const [accounts, settings, start, firstActivity] = await Promise.all([
    getFinanceAccounts(),
    getFinanceSettings(),
    getLedgerStart(),
    getAccountFirstActivity(),
  ]);
  // The ledger scoped to this account: the same read the Months page does for ?account=.
  const visible = start ? await getVisibleLedger({ from: start, to: thisMonth, accountIds: [account.id] }, today) : null;
  const overview = buildAccountsOverview(
    accounts,
    visible?.ledger ?? null,
    settings?.defaultAccountId ?? null,
    firstActivity,
  );
  // The balances of the other accounts (for the transfer dialog) need their own ledger.
  const everything = start ? await getVisibleLedger({ from: start, to: thisMonth }, today) : null;
  const all = buildAccountsOverview(accounts, everything?.ledger ?? null, settings?.defaultAccountId ?? null, firstActivity);
  const card = [...overview.active, ...overview.archived].find((item) => item.id === account.id)!;
  const transferAccounts = all.active.map(({ id, name, balance }) => ({ id, name, balance }));

  // Balance chart: month-end closings from the account's first month.
  const months = visible?.ledger.byAccount[account.id] ?? [];
  const firstMonth = openingMonth(account.openingDate, firstActivity[account.id] ?? null);
  const range = query.range === "all" ? "all" : "12m";
  const windowStart = addMonths(thisMonth, -(CHART_MONTHS - 1));
  const points = months
    .filter((m) => (firstMonth ? compareMonths(m.month, firstMonth) >= 0 : false))
    .filter((m) => range === "all" || compareMonths(m.month, windowStart) >= 0)
    .map((m) => ({ month: m.month, closing: m.closing }));

  // This account's transactions for the selected month.
  const filters = parseTransactionFilters({ month: query.month, account: account.id }, today);
  const page = await getTransactionsPage(filters);
  const search = searchFromParams({ account: account.id, month: filters.month });

  const rows = visible ? buildChainRows(visible.ledger.total) : [];
  const base = `/finance/accounts/${account.id}`;

  return (
    <>
      <FinanceHeader
        title={account.name}
        description={`${ACCOUNT_TYPE_LABELS[card.type]} account. Balance, month chain and transactions.`}
        breadcrumb={{ parent: { label: "Accounts", href: "/finance/accounts" } }}
        monthScoped
        showAdd={false}
        actions={<AccountDetailActions account={card} transferAccounts={transferAccounts} today={today} />}
      />
      <div className="flex flex-col gap-4">
        {card.archived ? (
          <div
            role="status"
            className="flex flex-wrap items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground"
          >
            <Badge variant="secondary">Archived</Badge>
            <span className="min-w-0 flex-1">
              Hidden from pickers and the Overview. Its history still counts and is read-only here; edit rows from the
              Transactions page.
            </span>
            <UnarchiveButton account={card} />
          </div>
        ) : null}

        <div className="flex items-center gap-3 rounded-xl border bg-card/80 px-4 py-3 backdrop-blur">
          <AccountIcon type={card.type} icon={card.icon} color={card.color} />
          <div>
            <p className="text-sm text-muted-foreground">Balance now</p>
            <p className={cn("text-2xl font-semibold tabular-nums", card.balance < 0 && "text-destructive")}>
              {formatMoney(card.balance)}
            </p>
          </div>
          <p className="ml-auto text-sm tabular-nums text-muted-foreground">
            {card.netChange === 0 ? "No change this month" : `${formatMoney(card.netChange, { sign: true })} this month`}
          </p>
        </div>

        <AccountBalanceChart
          points={points}
          range={range}
          hrefs={{ "12m": base, all: `${base}?range=all` }}
        />

        <section aria-labelledby="account-chain" className="flex flex-col gap-2">
          <h2 id="account-chain" className="text-sm font-semibold">
            Month chain
          </h2>
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed py-8 text-center text-sm text-muted-foreground">
              No months yet. Add a transaction and the chain starts with its month.
            </p>
          ) : (
            <MonthChain
              groups={groupChainByYear(rows)}
              showAdjustments={chainHasAdjustments(rows)}
              // An archived id would fall back to all accounts on the Months pages.
              account={card.archived ? null : account.id}
            />
          )}
        </section>

        <section aria-labelledby="account-transactions" className="flex flex-col gap-2">
          <h2 id="account-transactions" className="text-sm font-semibold">
            Transactions in {formatMonth(filters.month)}
          </h2>
          <TransactionsTable
            key={search}
            initialRows={page.rows}
            initialCursor={page.nextCursor}
            search={search}
            hasFilters={false}
            readOnly={card.archived}
          />
        </section>
      </div>
    </>
  );
}
