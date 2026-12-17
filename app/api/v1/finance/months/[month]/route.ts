import { notFound } from "next/navigation";

import { apiHandler } from "@/lib/api/handler";
import { accountQuery } from "@/lib/api/finance";
import {
  getFinanceAccountsForUser,
  getLedgerForUserRange,
  getLedgerStartForUser,
  getMonthStatementRowsForUser,
} from "@/lib/finance/data";
import { summarise } from "@/lib/finance/ledger";
import { compareMonths, isSelectableMonth } from "@/lib/finance/month";
import { buildStatement, resolveAccountParam } from "@/lib/finance/months";

export const dynamic = "force-dynamic";

// One month's statement: opening, every transaction with its running balance,
// per-day totals and the closing balance, for all accounts or `?account=`.
// A malformed or future month is a 404; a month before the start of history
// answers `statement: null`.
export const GET = apiHandler({
  query: accountQuery,
  handler: async ({ user, query, today, params }) => {
    const month = params.month;
    if (!isSelectableMonth(month, today)) notFound();

    const [start, accounts] = await Promise.all([getLedgerStartForUser(user.id), getFinanceAccountsForUser(user.id)]);
    const { accountId, fellBack } = resolveAccountParam(
      query.account,
      accounts.map((account) => ({ id: account.id, archived: account.archivedAt !== null })),
    );
    if (start === null || compareMonths(month, start) < 0) {
      return { month, start, accountId, fellBack, summary: null, statement: null };
    }
    const [ledger, rows] = await Promise.all([
      getLedgerForUserRange(user.id, { from: month, to: month, accountIds: accountId ? [accountId] : undefined }, today),
      getMonthStatementRowsForUser(user.id, month, accountId),
    ]);
    const ledgerMonth = ledger.total[0];
    return {
      month,
      start,
      accountId,
      fellBack,
      summary: summarise(ledgerMonth),
      statement: buildStatement(ledgerMonth.opening, rows, accountId),
    };
  },
});
