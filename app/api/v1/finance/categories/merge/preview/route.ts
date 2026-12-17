import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { previewMergeCategoriesCore } from "@/lib/finance/category-mutations";
import { previewMergeSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// The counts shown before a merge. Body: { fromId, intoId }. Changes nothing.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    const { fromId, intoId } = previewMergeSchema.parse(body);
    return previewMergeCategoriesCore(user.id, fromId, intoId);
  },
});
