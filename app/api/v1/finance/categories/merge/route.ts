import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { mergeCategoriesCore } from "@/lib/finance/category-mutations";
import { mergeCategoriesSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { fromId, intoId, confirmBudgets? }.
export const POST = apiHandler({
  body: financeBody,
  handler: async ({ user, body }) => mergeCategoriesCore(user.id, mergeCategoriesSchema.parse(body)),
});
