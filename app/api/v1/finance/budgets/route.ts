import { apiHandler } from "@/lib/api/handler";
import { monthFor, monthQuery } from "@/lib/api/finance";
import { loadBudgetsView } from "@/lib/finance/data";

export const dynamic = "force-dynamic";

// Budget vs actual for `?month=`: the month's effective budgets with spend, the
// totals, suggestions and the categories that can still take a budget.
export const GET = apiHandler({
  query: monthQuery,
  handler: ({ user, query, today }) => loadBudgetsView(user.id, monthFor(query, today), today),
});
