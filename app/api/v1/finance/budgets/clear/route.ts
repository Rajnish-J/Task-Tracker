import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { clearBudgetCore } from "@/lib/finance/mutations";
import { clearBudgetSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { categoryId, scope, month? }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    await clearBudgetCore(user.id, clearBudgetSchema.parse(body));
    return null;
  },
});
