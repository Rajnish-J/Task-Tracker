import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { moveAccountTransactionsCore } from "@/lib/finance/mutations";
import { moveAccountTransactionsSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Move every transaction of this account to another. Body: { toId }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body, params }) => {
    const values = moveAccountTransactionsSchema.parse({ ...body, fromId: params.id });
    return moveAccountTransactionsCore(user.id, values.fromId, values.toId);
  },
});
