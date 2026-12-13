import { describe, expect, it } from "vitest";

import { zeroNutrients } from "@/lib/health/nutrients";
import {
  createUndoToken,
  createWaterUndoToken,
  UNDO_TOKEN_TTL_MS,
  verifyUndoToken,
  verifyWaterUndoToken,
} from "@/lib/health/undo-token";

const SECRET = "test-secret";
const NOW = 1_800_000_000_000;

const input = {
  userId: "user-1",
  entry: {
    ...zeroNutrients(),
    calories: 237.6,
    id: "entry-1",
    foodItemId: "roti",
    foodName: "Roti",
    brand: null,
    quantity: 2,
    unit: "piece" as const,
    quantityInBase: 80,
    createdAt: "2026-12-13T08:00:00.000Z",
  },
  meal: { id: "meal-1", logDate: "2026-12-13", mealType: "breakfast" as const, notes: null },
};

describe("undo tokens", () => {
  it("round-trips the exact snapshot for the same user", () => {
    const token = createUndoToken(input, SECRET, NOW);
    const payload = verifyUndoToken(token, "user-1", SECRET, NOW + 1000);
    expect(payload?.entry).toEqual(input.entry);
    expect(payload?.meal).toEqual(input.meal);
  });

  it("rejects another user, an expired token, a wrong secret and a tampered body", () => {
    const token = createUndoToken(input, SECRET, NOW);
    expect(verifyUndoToken(token, "user-2", SECRET, NOW)).toBeNull();
    expect(verifyUndoToken(token, "user-1", SECRET, NOW + UNDO_TOKEN_TTL_MS + 1)).toBeNull();
    expect(verifyUndoToken(token, "user-1", "other-secret", NOW)).toBeNull();

    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ v: 1, expiresAt: NOW + 60_000, ...input, entry: { ...input.entry, calories: 0 } }),
    ).toString("base64url");
    expect(verifyUndoToken(`${forged}.${signature}`, "user-1", SECRET, NOW)).toBeNull();
    expect(verifyUndoToken("not-a-token", "user-1", SECRET, NOW)).toBeNull();
    expect(verifyUndoToken(42, "user-1", SECRET, NOW)).toBeNull();
  });
});

describe("water undo tokens", () => {
  const water = {
    id: "water-1",
    logDate: "2026-12-13",
    amountMl: 500,
    loggedAt: "2026-12-13T08:00:00.000Z",
    createdAt: "2026-12-13T08:00:00.000Z",
  };

  it("round-trips the exact drink for the same user", () => {
    const token = createWaterUndoToken({ userId: "user-1", water }, SECRET, NOW);
    expect(verifyWaterUndoToken(token, "user-1", SECRET, NOW + 1000)?.water).toEqual(water);
  });

  it("rejects another user, an expired token, a wrong secret and a tampered amount", () => {
    const token = createWaterUndoToken({ userId: "user-1", water }, SECRET, NOW);
    expect(verifyWaterUndoToken(token, "user-2", SECRET, NOW)).toBeNull();
    expect(verifyWaterUndoToken(token, "user-1", SECRET, NOW + UNDO_TOKEN_TTL_MS + 1)).toBeNull();
    expect(verifyWaterUndoToken(token, "user-1", "other-secret", NOW)).toBeNull();

    const [, signature] = token.split(".");
    const forged = Buffer.from(
      JSON.stringify({ v: 1, kind: "water", userId: "user-1", expiresAt: NOW + 60_000, water: { ...water, amountMl: 5000 } }),
    ).toString("base64url");
    expect(verifyWaterUndoToken(`${forged}.${signature}`, "user-1", SECRET, NOW)).toBeNull();
  });

  it("never accepts a food token as a water token, or the other way round", () => {
    const food = createUndoToken(input, SECRET, NOW);
    const drink = createWaterUndoToken({ userId: "user-1", water }, SECRET, NOW);
    expect(verifyWaterUndoToken(food, "user-1", SECRET, NOW)).toBeNull();
    expect(verifyUndoToken(drink, "user-1", SECRET, NOW)).toBeNull();
  });
});
