import { NextResponse } from "next/server";
import { z } from "zod";

import { apiFailure } from "@/lib/api/auth";
import { apiHandler } from "@/lib/api/handler";
import { createRateLimiter, FOOD_SEARCH_LIMITS } from "@/lib/health/food-ranking";
import { searchFoods } from "@/lib/health/food-search";

export const dynamic = "force-dynamic";

// One limiter per server instance, the same limits as /api/health/foods/search.
const limiter = createRateLimiter(FOOD_SEARCH_LIMITS.rateLimit);

const query = z.object({
  q: z.string().default(""),
  limit: z.coerce.number().int().min(1).max(FOOD_SEARCH_LIMITS.maxLimit).default(FOOD_SEARCH_LIMITS.defaultLimit),
});

// Autocomplete over the catalog and the user's own foods, ranked. A query under
// the minimum length returns [] so a client can debounce freely.
export const GET = apiHandler({
  query,
  handler: async ({ user, query }) => {
    if (query.q.trim().length < FOOD_SEARCH_LIMITS.minQueryLength) return [];
    const allowed = limiter.check(user.id);
    if (!allowed.ok) {
      throw NextResponse.json(apiFailure("limit", "Too many searches. Wait a moment."), {
        status: 429,
        headers: { "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) },
      });
    }
    return searchFoods(user.id, query.q, query.limit);
  },
});
