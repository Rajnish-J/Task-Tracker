import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { deleteCategoryCore, updateCategoryCore } from "@/lib/finance/category-mutations";
import { categoryIdSchema, updateCategorySchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

// Body: { name, icon?, color? }.
export const PATCH = apiHandler({
  body: financeBody,
  handler: async ({ user, body, params }) =>
    updateCategoryCore(user.id, updateCategorySchema.parse({ ...body, id: params.id })),
});

// Only a category nothing refers to can be deleted (409 "in_use" otherwise).
export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await deleteCategoryCore(user.id, categoryIdSchema.parse({ id: params.id }).id);
    return null;
  },
});
