import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { healthBody, parseFoodBody } from "@/lib/api/health";
import { FOOD_CATEGORY_VALUES, FOOD_DIET_VALUES } from "@/lib/health/constants";
import { getFoodCatalogPageForUser } from "@/lib/health/data";
import { createCustomFoodCore } from "@/lib/health/mutations";

export const dynamic = "force-dynamic";

const query = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(FOOD_CATEGORY_VALUES).optional(),
  diet: z.enum(FOOD_DIET_VALUES).optional(),
  scope: z.enum(["all", "catalog", "custom"]).default("all"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});

// Browse the catalog plus the user's own foods, a page at a time.
export const GET = apiHandler({
  query,
  handler: async ({ user, query }) =>
    getFoodCatalogPageForUser(user.id, {
      query: query.q || null,
      category: query.category ?? null,
      diet: query.diet ?? null,
      scope: query.scope,
      page: query.page,
      pageSize: query.pageSize,
    }),
});

// Creates one of the user's own foods (same fields as the web form; `aliases`
// and `servings` may be arrays). The owner is always the signed-in user.
export const POST = apiHandler({
  body: healthBody,
  handler: async ({ user, body }) => createCustomFoodCore(user.id, parseFoodBody(body)),
});
