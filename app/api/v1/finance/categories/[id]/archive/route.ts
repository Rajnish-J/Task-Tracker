import { apiHandler } from "@/lib/api/handler";
import { archiveCategoryCore, unarchiveCategoryCore } from "@/lib/finance/category-mutations";
import { categoryIdSchema } from "@/lib/finance/schemas";

export const dynamic = "force-dynamic";

export const POST = apiHandler({
  handler: async ({ user, params }) => {
    await archiveCategoryCore(user.id, categoryIdSchema.parse({ id: params.id }).id);
    return null;
  },
});

export const DELETE = apiHandler({
  handler: async ({ user, params }) => {
    await unarchiveCategoryCore(user.id, categoryIdSchema.parse({ id: params.id }).id);
    return null;
  },
});
