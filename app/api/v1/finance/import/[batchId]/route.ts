import { apiHandler } from "@/lib/api/handler";
import { FinanceValidationError } from "@/lib/finance/errors";
import { undoImportCore } from "@/lib/finance/import/history";

export const dynamic = "force-dynamic";

// Undo an import.
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    if (!/^[a-z0-9]{1,64}$/.test(params.batchId)) {
      throw new FinanceValidationError("invalid", "That import no longer exists.");
    }
    return undoImportCore(user.id, params.batchId);
  },
});
