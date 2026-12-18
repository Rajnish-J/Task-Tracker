import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { setBudgetsBulkCore } from "@/lib/finance/mutations";
import { bulkBudgetsSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Edit all. Body: { scope, month?, items: [{ categoryId, amount }] }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => setBudgetsBulkCore(user.id, bulkBudgetsSchema.parse(body)),
});
