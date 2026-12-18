import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { reorderCategoriesCore } from "@/lib/finance/category-mutations";
import { reorderCategoriesSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { orderedIds }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => {
    await reorderCategoriesCore(user.id, reorderCategoriesSchema.parse(body).orderedIds);
    return null;
  },
});
