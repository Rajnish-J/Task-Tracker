import { describe, expect, it } from "vitest";

import {
  createRateLimiter,
  escapeLike,
  normalizeSearchQuery,
  rankFoodMatches,
  type FoodSearchCandidate,
} from "../food-ranking";
import { buildFoodSearchText, normalizeFoodName } from "../food-text";

let nextId = 0;

function food(
  name: string,
  options: { aliases?: string[]; brand?: string; custom?: boolean; score?: number } = {},
): FoodSearchCandidate {
  return {
    id: `f${nextId++}`,
    name,
    nameNormalized: normalizeFoodName(name),
    brand: options.brand ?? null,
    category: "other",
    baseUnit: "g",
    servingLabel: null,
    servingSizeG: null,
    calories: 100,
    proteinG: 1,
    carbsG: 1,
    sugarG: 0,
    fatG: 1,
    fiberG: 0,
    isCustom: options.custom ?? false,
    searchText: buildFoodSearchText(name, options.brand, [...(options.aliases ?? []), "indian"]),
    score: options.score ?? 0.5,
  };
}

// A small catalog shaped like the dev seed.
const CATALOG = [
  food("Carrot halwa", { score: 0.6 }),
  food("Roti", { aliases: ["chapati", "phulka", "whole wheat roti"], score: 0.5 }),
  food("Steamed rice", { aliases: ["white rice", "chawal"], score: 0.7 }),
  food("Rice idli", { score: 0.7 }),
  food("Fried rice with vegetables", { score: 0.7 }),
  food("Masala chai", { aliases: ["chai", "milk tea"], score: 0.8 }),
  food("Chai latte", { score: 0.8 }),
  food("Paneer", { aliases: ["cottage cheese"], score: 0.6 }),
  food("Paneer butter masala", { score: 0.6 }),
  food("Palak paneer", { score: 0.6 }),
  food("Toor dal", { aliases: ["arhar dal", "dal tadka"], score: 0.6 }),
];

// The database only returns rows whose searchText contains the query (or is
// trigram-similar to it); mimic the substring part.
const prefiltered = (query: string, candidates: FoodSearchCandidate[]) =>
  candidates.filter((candidate) => candidate.searchText.includes(normalizeFoodName(query)));

const names = (query: string, candidates = CATALOG) =>
  rankFoodMatches(query, prefiltered(query, candidates)).map((result) => result.name);

describe("rankFoodMatches", () => {
  it('puts Roti first for "rot", ahead of substring matches', () => {
    expect(names("rot")[0]).toBe("Roti");
    expect(names("rot")).toContain("Carrot halwa");
    expect(names("rot").indexOf("Carrot halwa")).toBeGreaterThan(0);
  });

  it("finds Roti by its alias", () => {
    expect(names("chapati")).toEqual(["Roti"]);
  });

  it('ranks name prefixes before word prefixes for "rice"', () => {
    expect(names("rice").slice(0, 2)).toEqual(["Rice idli", "Steamed rice"]);
  });

  it('prefers the shorter word-prefix match for "chai"', () => {
    expect(names("chai").slice(0, 2)).toEqual(["Chai latte", "Masala chai"]);
  });

  it('puts the exact name first for "paneer"', () => {
    expect(names("paneer")).toEqual(["Paneer", "Paneer butter masala", "Palak paneer"]);
  });

  it("matches multi-word queries word by word", () => {
    // "dal tad" isn't a substring of anything; the trigram predicate finds it.
    expect(rankFoodMatches("dal tad", CATALOG).map((result) => result.name)[0]).toBe("Toor dal");
  });

  it("drops weak fuzzy matches when a real match exists, keeps strong ones", () => {
    const fuzzyWeak = { ...food("Roti", { aliases: ["chapati"] }), score: 0.6 };
    const fuzzyStrong = { ...food("Chapati roll"), searchText: "chapati roll", score: 0.8 };
    const chai = food("Masala chai", { aliases: ["chai"], score: 0.9 });
    expect(rankFoodMatches("chai", [chai, fuzzyWeak]).map((result) => result.name)).toEqual(["Masala chai"]);
    expect(rankFoodMatches("chapatti", [fuzzyWeak, fuzzyStrong]).map((result) => result.name)).toEqual([
      "Chapati roll",
      "Roti",
    ]);
  });

  it("lets a custom food hide the global food with the same name and brand", () => {
    const custom = food("Roti", { custom: true });
    const results = rankFoodMatches("roti", prefiltered("roti", [...CATALOG, custom]));
    expect(results.filter((result) => result.name === "Roti")).toEqual([expect.objectContaining({ id: custom.id, isCustom: true })]);
  });

  it("keeps a global food when the custom one has a different brand", () => {
    const custom = food("Roti", { custom: true, brand: "Home" });
    expect(rankFoodMatches("roti", prefiltered("roti", [...CATALOG, custom])).filter((result) => result.name === "Roti")).toHaveLength(2);
  });

  it("respects the limit and strips internal fields", () => {
    const results = rankFoodMatches("a", CATALOG, 3);
    expect(results).toHaveLength(3);
    expect(results[0]).not.toHaveProperty("searchText");
    expect(results[0]).not.toHaveProperty("score");
  });
});

describe("normalizeSearchQuery", () => {
  it("rejects queries under 2 characters", () => {
    expect(normalizeSearchQuery("r")).toBeNull();
    expect(normalizeSearchQuery("  ! ")).toBeNull();
    expect(normalizeSearchQuery(null)).toBeNull();
    expect(normalizeSearchQuery(" Rot ")).toBe("rot");
  });

  it("caps the length and keeps Devanagari", () => {
    expect(normalizeSearchQuery("a".repeat(200))).toHaveLength(80);
    expect(normalizeSearchQuery("दाल")).toBe("दाल");
  });
});

describe("escapeLike", () => {
  it("escapes LIKE wildcards and the escape character", () => {
    expect(escapeLike("50%_off\\")).toBe("50\\%\\_off\\\\");
  });
});

describe("createRateLimiter", () => {
  it("allows `limit` hits per window, per key", () => {
    let now = 0;
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: () => now });
    expect([1, 2, 3].map(() => limiter.check("a").ok)).toEqual([true, true, true]);
    expect(limiter.check("a")).toEqual({ ok: false, retryAfterMs: 1000 });
    expect(limiter.check("b").ok).toBe(true);

    now = 400;
    expect(limiter.check("a")).toEqual({ ok: false, retryAfterMs: 600 });
    now = 1001;
    expect(limiter.check("a").ok).toBe(true);
  });
});
