import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { deleteTransactionsCore, updateTransactionCore } from "@/lib/finance/mutations";
import { toTransactionInput, updateTransactionSchema } from "@/lib/finance/schemas";
import { latestTimeToday } from "@/lib/finance/transaction-time";
import { createFinanceUndoToken } from "@/lib/finance/undo-token";
import { undoSecret } from "@/lib/health/undo-token";

export const dynamic = "force-dynamic";

// Edit: the same body as a create. Leaving `occurredTime` out keeps the
// stored time; "" clears it. Answers `{ id, changed }`.
export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ request, user, body, today, params }) => {
    const schema = updateTransactionSchema(today, latestTimeToday(today, request.headers.get("x-timezone")));
    return updateTransactionCore(user.id, toTransactionInput(schema.parse({ ...body, id: params.id })));
  },
});

// Delete one. Answers an `undoToken` for POST /transactions/restore (valid for
// two minutes).
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    const rows = await deleteTransactionsCore(user.id, [params.id]);
    return {
      count: rows.length,
      totalMinor: rows.reduce((sum, row) => sum + Math.abs(row.amountMinor), 0),
      undoToken: createFinanceUndoToken({ userId: user.id, rows }, undoSecret()),
    };
  },
});
