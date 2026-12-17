import { apiHandler } from "@/lib/api/handler";
import { accountQuery } from "@/lib/api/finance";
import { getFinanceAccountsForUser, getLedgerStartForUser, getVisibleLedgerForUser } from "@/lib/finance/data";
import { currentMonth } from "@/lib/finance/month";
import { buildChainRows, resolveAccountParam } from "@/lib/finance/months";

export const dynamic = "force-dynamic";

// The carry-forward chain from the start of history to this month, oldest
// first (gap months folded into runs, as on the web). `?account=` narrows it to
// one account; an unknown or archived one answers all accounts with
// `fellBack: true`.
export const GET = apiHandler({
  query: accountQuery,
  handler: async ({ user, query, today }) => {
    const [accounts, start] = await Promise.all([getFinanceAccountsForUser(user.id), getLedgerStartForUser(user.id)]);
    const { accountId, fellBack } = resolveAccountParam(
      query.account,
      accounts.map((account) => ({ id: account.id, archived: account.archivedAt !== null })),
    );
    const visible = start
      ? await getVisibleLedgerForUser(
          user.id,
          { from: start, to: currentMonth(today), accountIds: accountId ? [accountId] : undefined },
          today,
        )
      : null;
    return { start, accountId, fellBack, rows: visible ? buildChainRows(visible.ledger.total) : [] };
  },
});
