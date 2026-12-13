import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { auth } from "@/lib/auth";
import { createRateLimiter, FOOD_SEARCH_LIMITS } from "@/lib/health/food-ranking";
import { searchFoods } from "@/lib/health/food-search";

// GET /api/health/foods/search?q=rot&limit=12 — autocomplete for the food
// combobox (spec 4 HT-FOOD-05). Returns the global catalog plus the signed-in
// user's custom foods, ranked. A query under 2 characters returns [] (not a
// 400) so the client can debounce freely.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

// One limiter per server instance; see createRateLimiter.
const limiter = createRateLimiter(FOOD_SEARCH_LIMITS.rateLimit);

function parseLimit(value: string | null): number {
  const parsed = Number.parseInt(value ?? "", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return FOOD_SEARCH_LIMITS.defaultLimit;
  return Math.min(parsed, FOOD_SEARCH_LIMITS.maxLimit);
}

export async function GET(request: NextRequest) {
  // A JSON 401 rather than getCurrentUserId()'s redirect: fetch callers
  // can't follow a redirect to the login page.
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    return NextResponse.json({ error: "Sign in to search foods." }, { status: 401, headers: NO_STORE });
  }
  const userId = session.user.id;

  const q = request.nextUrl.searchParams.get("q") ?? "";
  if (q.trim().length < FOOD_SEARCH_LIMITS.minQueryLength) {
    return NextResponse.json([], { headers: NO_STORE });
  }

  const allowed = limiter.check(userId);
  if (!allowed.ok) {
    return NextResponse.json(
      { error: "Too many searches. Wait a moment." },
      { status: 429, headers: { ...NO_STORE, "Retry-After": String(Math.ceil(allowed.retryAfterMs / 1000)) } },
    );
  }

  const results = await searchFoods(userId, q, parseLimit(request.nextUrl.searchParams.get("limit")));
  return NextResponse.json(results, { headers: NO_STORE });
}
