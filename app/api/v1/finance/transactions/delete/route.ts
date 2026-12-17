import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { deleteTransactionsCore } from "@/lib/finance/mutations";
import { deleteTransactionsSchema } from "@/lib/finance/schemas";
import { createFinanceUndoToken } from "@/lib/finance/undo-token";
import { undoSecret } from "@/lib/health/undo-token";

export const dynamic = "force-dynamic";

// Bulk delete. Body: { ids }. Answers `{ count, totalMinor, undoToken }`.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    const { ids } = deleteTransactionsSchema.parse(body);
    const rows = await deleteTransactionsCore(user.id, ids);
    return {
      count: rows.length,
      totalMinor: rows.reduce((sum, row) => sum + Math.abs(row.amountMinor), 0),
      undoToken: createFinanceUndoToken({ userId: user.id, rows }, undoSecret()),
    };
  },
});
