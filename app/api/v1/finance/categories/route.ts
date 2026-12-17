import { apiHandler } from "@/lib/api/handler";
import { financeBody } from "@/lib/api/finance";
import { db } from "@/lib/db";
import { getCategoryNodes } from "@/lib/finance/category-queries";
import { createCategoryCore, createCategoryInlineCore } from "@/lib/finance/category-mutations";
import { categorySchema, inlineCategorySchema } from "@/lib/finance/schemas";
import { z } from "zod";

export const dynamic = "force-dynamic";

// The category tree (top-level nodes with their children) and each one's
// usage this calendar year.
export const GET = apiHandler({
  handler: ({ user, today }) => getCategoryNodes(db, user.id, `${today.slice(0, 4)}-01-01`),
});

// Body: { kind, parentId?, name, icon?, color? }. With `?inline=1`, the add
// dialog's "+ New category": an existing sibling of that name is returned
// instead of failing.
export const POST = apiHandler({
  query: z.object({ inline: z.string().optional() }),
  body: financeBody,
  handler: async ({ user, body, query }) =>
    query.inline ? createCategoryInlineCore(user.id, inlineCategorySchema.parse(body)) : createCategoryCore(user.id, categorySchema.parse(body)),
});
