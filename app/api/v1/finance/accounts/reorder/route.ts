import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { reorderAccountsCore } from "@/lib/finance/mutations";
import { reorderAccountsSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { orderedIds }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    await reorderAccountsCore(user.id, reorderAccountsSchema.parse(body).orderedIds);
    return null;
  },
});
