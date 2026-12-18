import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { reconcileAccountCore } from "@/lib/finance/mutations";
import { reconcileSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { onDate, actualBalanceMinor, note? }. Posts an adjustment when the
// computed balance differs.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body, params, today }) =>
    reconcileAccountCore(user.id, reconcileSchema(today).parse({ ...body, accountId: params.id }), today),
});
