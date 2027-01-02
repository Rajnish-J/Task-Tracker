import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { budgetWarningFor } from "@/lib/finance/budgets";
import { loadBudgetStanding, loadTransactionsPage, loadTransactionTotals } from "@/lib/finance/data";
import { currentMonth } from "@/lib/finance/month";
import { bulkUpdateTransactionsCore, createTransactionCore } from "@/lib/finance/mutations";
import { bulkUpdateTransactionsSchema, toTransactionInput, transactionSchema } from "@/lib/finance/schemas";
import { decodeCursor, parseTransactionFilters } from "@/lib/finance/transaction-filters";
import { latestTimeToday } from "@/lib/finance/transaction-time";
import { FinanceValidationError } from "@/lib/finance/errors";

export const dynamic = "force-dynamic";


// Filters are the web's query string: `month`, `from` + `to`, `range=all`,
// `kind`, `account`, `category` (comma-separated ids) and `q`. Paging is a
// cursor: pass the previous answer's `nextCursor` as `cursor`. The first page
// (no cursor) also carries `totals` over every row that matches.
export const GET = apiHandler({
  query: z.record(z.string(), z.string()),
  handler: async ({ user, query, today }) => {
    const { cursor: rawCursor, ...params } = query;
    const filters = parseTransactionFilters(params, today);
    const cursor = rawCursor ? decodeCursor(rawCursor) : null;
    if (rawCursor && !cursor) throw new FinanceValidationError("invalid", "That page cursor isn't valid.", { cursor: "Not valid." });
    const page = await loadTransactionsPage(user.id, filters, cursor);
    const totals = cursor ? undefined : await loadTransactionTotals(user.id, filters);
    return { ...page, totals };
  },
});

// Body: { kind: "income" | "expense" | "transfer" | "adjustment", amount: "8,000",
// occurredOn, occurredTime? ("HH:mm"), accountId, toAccountId? (transfers), categoryId, subcategoryId?,
// description? }. An expense that pushes its category's budget past 80% or 100%
// this month answers a `budget` warning too.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ request, user, body, today }) => {
    const latestTime = latestTimeToday(today, request.headers.get("x-timezone"));
    const transaction = toTransactionInput(transactionSchema(today, latestTime).parse(body));
    const month = currentMonth(today);
    const watched =
      transaction.kind === "expense" && transaction.occurredOn.startsWith(month)
        ? await loadBudgetStanding(user.id, month, transaction.categoryId)
        : null;
    const result = await createTransactionCore(user.id, transaction);
    const budget =
      watched && transaction.kind === "expense"
        ? (budgetWarningFor(watched.name, watched.budgetMinor, watched.spentMinor, transaction.amountMinor) ?? undefined)
        : undefined;
    return budget ? { ...result, budget } : result;
  },
});

// Bulk edit. Body: { ids, categoryId?, subcategoryId?, accountId? }.
export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => bulkUpdateTransactionsCore(user.id, bulkUpdateTransactionsSchema.parse(body)),
});
