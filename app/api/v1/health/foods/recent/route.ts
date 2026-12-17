import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { getRecentFoodsForUser } from "@/lib/health/data";

export const dynamic = "force-dynamic";

// The foods the user logged most recently, for quick add.
export const GET = apiHandler({
  query: z.object({ limit: z.coerce.number().int().min(1).max(20).default(5) }),
  handler: async ({ user, query }) => getRecentFoodsForUser(user.id, query.limit),
});
