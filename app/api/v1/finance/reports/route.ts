import { apiHandler } from "@/lib/api/handler";
import { accountQuery } from "@/lib/api/finance";
import { getFinanceAccountsForUser, getReportDataForUser } from "@/lib/finance/data";
import { buildMonthComparison, parseReportRange } from "@/lib/finance/reports";
import { resolveAccountParam } from "@/lib/finance/months";
import { z } from "zod";

export const dynamic = "force-dynamic";

// Report data for `?range=` (3m | 6m | 12m | ytd | all, default 12m, a bad
// value means the default) and `?account=` (an unknown or archived one means
// all accounts, with `fellBack: true`). `data` is null before there is any
// history. The KPIs are built from the same months chain as /finance/months.
export const GET = apiHandler({
  query: accountQuery.extend({ range: z.string().optional() }),
  handler: async ({ user, query, today }) => {
    const range = parseReportRange(query.range);
    const accounts = await getFinanceAccountsForUser(user.id);
    const { accountId, fellBack } = resolveAccountParam(
      query.account,
      accounts.map((account) => ({ id: account.id, archived: account.archivedAt !== null })),
    );
    const data = await getReportDataForUser(user.id, range, accountId, today);
    const comparison = data
      ? buildMonthComparison(
          data.categorySums,
          data.categories,
          data.months.map((month) => month.month),
        )
      : null;
    return { range, accountId, fellBack, data, comparison };
  },
});
