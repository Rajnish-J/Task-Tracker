import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { previewReconcileCore } from "@/lib/finance/mutations";
import { reconcilePreviewSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { onDate }. The balance the app computes for that day; changes nothing.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body, params, today }) =>
    previewReconcileCore(user.id, reconcilePreviewSchema(today).parse({ ...body, accountId: params.id })),
});
