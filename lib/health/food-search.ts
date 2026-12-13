import { and, asc, desc, eq, isNull, or, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { foodItems } from "@/lib/db/schema";
import type { FoodBaseUnit, FoodCategory } from "@/lib/health/constants";
import {
  escapeLike,
  FOOD_SEARCH_LIMITS,
  normalizeSearchQuery,
  rankFoodMatches,
  type FoodSearchCandidate,
  type FoodSearchResult,
} from "@/lib/health/food-ranking";

// Food search query (spec 4 HT-FOOD-05). Fetches up to candidateLimit rows
// the user may see (global catalog plus their own custom foods) that match by
// substring or trigram word similarity. Both predicates are served by the GIN
// trigram index on searchText. rankFoodMatches then orders them.

const UNDEFINED_FUNCTION = "42883";

function isUndefinedFunction(error: unknown): boolean {
  const err = error as { code?: string; cause?: { code?: string } } | null;
  return err?.code === UNDEFINED_FUNCTION || err?.cause?.code === UNDEFINED_FUNCTION;
}

async function fetchCandidates(userId: string, query: string, useTrigram: boolean): Promise<FoodSearchCandidate[]> {
  const pattern = `%${escapeLike(query)}%`;
  const contains: SQL = sql`${foodItems.searchText} ilike ${pattern} escape '\\'`;
  const score = useTrigram
    ? sql<number>`word_similarity(${query}, ${foodItems.searchText})`.mapWith(Number)
    : sql<number>`0`.mapWith(Number);

  const rows = await db
    .select({
      id: foodItems.id,
      name: foodItems.name,
      nameNormalized: foodItems.nameNormalized,
      brand: foodItems.brand,
      category: foodItems.category,
      baseUnit: foodItems.baseUnit,
      servingLabel: foodItems.servingLabel,
      servingSizeG: foodItems.servingSizeG,
      calories: foodItems.calories,
      proteinG: foodItems.proteinG,
      carbsG: foodItems.carbsG,
      sugarG: foodItems.sugarG,
      fatG: foodItems.fatG,
      fiberG: foodItems.fiberG,
      ownerUserId: foodItems.ownerUserId,
      searchText: foodItems.searchText,
      score,
    })
    .from(foodItems)
    .where(
      and(
        or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId)),
        useTrigram ? or(contains, sql`${query} <% ${foodItems.searchText}`) : contains,
      ),
    )
    .orderBy(desc(score), asc(sql`length(${foodItems.name})`))
    .limit(FOOD_SEARCH_LIMITS.candidateLimit);

  return rows.map(({ ownerUserId, ...row }) => ({
    ...row,
    category: row.category as FoodCategory,
    baseUnit: row.baseUnit as FoodBaseUnit,
    isCustom: ownerUserId !== null,
  }));
}

// Ranked foods for `rawQuery`, or [] when the query is under 2 characters.
// userId must come from the session.
export async function searchFoods(
  userId: string,
  rawQuery: string,
  limit: number = FOOD_SEARCH_LIMITS.defaultLimit,
): Promise<FoodSearchResult[]> {
  const query = normalizeSearchQuery(rawQuery);
  if (!query) return [];
  let candidates: FoodSearchCandidate[];
  try {
    candidates = await fetchCandidates(userId, query, true);
  } catch (error) {
    // pg_trgm missing (db:health fell back to a B-tree index): substring only.
    if (!isUndefinedFunction(error)) throw error;
    candidates = await fetchCandidates(userId, query, false);
  }
  return rankFoodMatches(query, candidates, limit);
}
