import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { FinanceValidationError } from "@/lib/finance/errors";
import { restoreTransactionsCore } from "@/lib/finance/mutations";
import { undoDeleteSchema } from "@/lib/finance/schemas";
import { verifyFinanceUndoToken } from "@/lib/finance/undo-token";
import { undoSecret } from "@/lib/health/undo-token";

export const dynamic = "force-dynamic";

// Undo a delete. Body: { token } from the delete's answer. An expired or
// foreign token is a 410.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    const { token } = undoDeleteSchema.parse(body);
    const payload = verifyFinanceUndoToken(token, user.id, undoSecret());
    if (!payload) throw new FinanceValidationError("undo_expired", "Undo is no longer available.");
    return restoreTransactionsCore(user.id, payload.rows);
  },
});
