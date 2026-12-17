import { apiHandler } from "@/lib/api/handler";
import { monthFor, monthQuery } from "@/lib/api/finance";
import { getOverviewDataForUser } from "@/lib/finance/view-data";

export const dynamic = "force-dynamic";

// The Overview's widgets for `?month=` (default: this month): the month hero,
// the account strip, top budgets, what is due, recent transactions and the
// six-month trend. Each widget is `{ ok, data }`, so one failing read doesn't
// blank the rest.
export const GET = apiHandler({
  query: monthQuery,
  handler: ({ user, query, today }) => getOverviewDataForUser(user.id, monthFor(query, today), today),
});
