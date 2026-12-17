import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { deleteTransactionsCore, updateTransactionCore } from "@/lib/finance/mutations";
import { toTransactionInput, updateTransactionSchema } from "@/lib/finance/schemas";
import { createFinanceUndoToken } from "@/lib/finance/undo-token";
import { undoSecret } from "@/lib/health/undo-token";

export const dynamic = "force-dynamic";

// Edit: the same body as a create. Answers `{ id, changed }`.
export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ user, body, today, params }) =>
    updateTransactionCore(user.id, toTransactionInput(updateTransactionSchema(today).parse({ ...body, id: params.id }))),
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
