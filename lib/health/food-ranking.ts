import type { FoodBaseUnit, FoodCategory, FoodDiet, FoodEntryUnit, FoodServing } from "./constants";
import { normalizeFoodName } from "./food-text";

// Pure parts of food search (spec 4 HT-FOOD-05): result types, ranking,
// LIKE escaping and the per-user rate limiter. The SQL lives in
// food-search.ts; keeping this file free of database imports lets the client
// components and the unit tests use it.

// What the search API returns for each food. Nutrients are per 100 base units.
export type FoodSearchResult = {
  id: string;
  name: string;
  brand: string | null;
  category: FoodCategory;
  baseUnit: FoodBaseUnit;
  servingLabel: string | null;
  servingSizeG: number | null;
  calories: number;
  proteinG: number;
  carbsG: number;
  sugarG: number;
  fatG: number;
  fiberG: number;
  // The signed-in user's own custom food.
  isCustom: boolean;
  // Veg / non-veg, when the source said.
  diet?: FoodDiet | null;
  // Named portions, offered as quick picks when logging.
  servings?: FoodServing[] | null;
  // Recent foods only (spec 9 HT-ADD-04): the quantity last logged, which
  // the composer prefills.
  lastUsed?: { quantity: number; unit: FoodEntryUnit };
};

// A row from the candidate query, before ranking.
export type FoodSearchCandidate = FoodSearchResult & {
  nameNormalized: string;
  searchText: string;
  // pg_trgm word_similarity(query, searchText), 0–1.
  score: number;
};

export const FOOD_SEARCH_LIMITS = {
  minQueryLength: 2,
  maxQueryLength: 80,
  defaultLimit: 12,
  maxLimit: 25,
  // Rows fetched from the database before ranking.
  candidateLimit: 60,
  rateLimit: { limit: 30, windowMs: 10_000 },
} as const;

// "50%_off\" -> "50\%\_off\\" for LIKE ... ESCAPE '\'.
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

// Normalized query, or null when it's too short to search.
export function normalizeSearchQuery(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const query = normalizeFoodName(raw.trim().slice(0, FOOD_SEARCH_LIMITS.maxQueryLength));
  return query.length >= FOOD_SEARCH_LIMITS.minQueryLength ? query : null;
}

function words(text: string): string[] {
  return text.split(" ").filter(Boolean);
}

// Every query word starts some word of `text`: "dal tad" matches "dal tadka".
function allWordsPrefix(queryWords: string[], textWords: string[]): boolean {
  return queryWords.every((word) => textWords.some((candidate) => candidate.startsWith(word)));
}

// Lower is better.
function matchTier(query: string, candidate: FoodSearchCandidate): number {
  const name = candidate.nameNormalized;
  const queryWords = words(query);
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (allWordsPrefix(queryWords, words(name))) return 2;
  // Aliases, brand and cuisine live in searchText.
  if (allWordsPrefix(queryWords, words(candidate.searchText))) return 3;
  if (name.includes(query)) return 4;
  if (candidate.searchText.includes(query)) return 5;
  return FUZZY_TIER;
}

// Fuzzy-only (trigram) matches below this score are dropped when anything
// matched properly: "chai" shouldn't list Roti because "chapati" shares "cha".
// Typos still work: "chapatti" scores 0.78 against "chapati".
const FUZZY_KEEP_SCORE = 0.75;
const FUZZY_TIER = 6;

// Exact name > name prefix > word prefix > alias prefix > substring > fuzzy;
// ties go to the higher trigram score, then the shorter name. A user's custom
// food hides a global food with the same name and brand.
export function rankFoodMatches(
  rawQuery: string,
  candidates: FoodSearchCandidate[],
  limit: number = FOOD_SEARCH_LIMITS.defaultLimit,
): FoodSearchResult[] {
  const query = normalizeFoodName(rawQuery);
  if (!query) return [];

  const customKeys = new Set(
    candidates.filter((food) => food.isCustom).map((food) => `${food.nameNormalized}\u0000${food.brand ?? ""}`),
  );
  const visible = candidates.filter(
    (food) => food.isCustom || !customKeys.has(`${food.nameNormalized}\u0000${food.brand ?? ""}`),
  );

  const tiered = visible.map((food) => ({ food, tier: matchTier(query, food) }));
  const hasRealMatch = tiered.some(({ tier }) => tier < FUZZY_TIER);
  return tiered
    .filter(({ food, tier }) => !hasRealMatch || tier < FUZZY_TIER || food.score >= FUZZY_KEEP_SCORE)
    .sort(
      (a, b) =>
        a.tier - b.tier ||
        b.food.score - a.food.score ||
        a.food.name.length - b.food.name.length ||
        a.food.name.localeCompare(b.food.name),
    )
    .slice(0, limit)
    .map(({ food }) => toSearchResult(food));
}

export function toSearchResult(food: FoodSearchResult): FoodSearchResult {
  return {
    id: food.id,
    name: food.name,
    brand: food.brand,
    category: food.category,
    baseUnit: food.baseUnit,
    servingLabel: food.servingLabel,
    servingSizeG: food.servingSizeG,
    calories: food.calories,
    proteinG: food.proteinG,
    carbsG: food.carbsG,
    sugarG: food.sugarG,
    fatG: food.fatG,
    fiberG: food.fiberG,
    isCustom: food.isCustom,
    diet: food.diet ?? null,
    servings: food.servings ?? null,
  };
}

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

export type RateLimitResult = { ok: true } | { ok: false; retryAfterMs: number };

// Sliding-window limiter kept in memory per server instance. Enough to stop a
// keystroke flood from one tab; it isn't shared across serverless instances.
export function createRateLimiter({
  limit,
  windowMs,
  now = Date.now,
}: {
  limit: number;
  windowMs: number;
  now?: () => number;
}) {
  const hits = new Map<string, number[]>();
  let lastSweep = now();

  return {
    check(key: string): RateLimitResult {
      const time = now();
      const cutoff = time - windowMs;
      // Drop idle keys now and then so the map can't grow without bound.
      if (time - lastSweep > windowMs * 6) {
        for (const [k, stamps] of hits) if (stamps[stamps.length - 1] <= cutoff) hits.delete(k);
        lastSweep = time;
      }
      const recent = (hits.get(key) ?? []).filter((stamp) => stamp > cutoff);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return { ok: false, retryAfterMs: recent[0] + windowMs - time };
      }
      recent.push(time);
      hits.set(key, recent);
      return { ok: true };
    },
  };
}
