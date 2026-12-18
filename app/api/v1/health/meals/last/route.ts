import { z } from "zod";

import { apiHandler } from "@/lib/api/handler";
import { getLastMealOfTypeForUser } from "@/lib/health/data";
import { mealTypeSchema } from "@/lib/health/validation";

export const dynamic = "force-dynamic";

// "Repeat last meal": the newest meal of this type, or null.
export const GET = apiHandler({
  query: z.object({ mealType: mealTypeSchema }),
  handler: async ({ user, query }) => getLastMealOfTypeForUser(user.id, query.mealType),
});
