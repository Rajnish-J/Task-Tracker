import { describe, expect, it } from "vitest";

import { zeroNutrients } from "@/lib/health/nutrients";
import {
  createActivityUndoToken,
  createUndoToken,
  createWaterUndoToken,
  UNDO_TOKEN_TTL_MS,
  verifyActivityUndoToken,
  verifyUndoToken,
  verifyWaterUndoToken,
  type DeletedActivity,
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

describe("activity undo tokens (spec 7 HT-ACT-06)", () => {
  const walk: DeletedActivity = {
    id: "act-1",
    logDate: "2026-12-13",
    type: "walking",
    steps: 4200,
    durationMin: null,
    distanceKm: 3.36,
    intensity: "moderate",
    caloriesBurned: null,
    caloriesBurnedManual: false,
    notes: null,
    createdAt: "2026-12-13T08:00:00.000Z",
    updatedAt: "2026-12-13T08:00:00.000Z",
  };
  const run: DeletedActivity = { ...walk, id: "act-2", type: "running", steps: 3000, durationMin: 20, caloriesBurned: 257 };

  it("round-trips a delete and a merge exactly", () => {
    const deleted = createActivityUndoToken({ userId: "user-1", restore: [walk], remove: null }, SECRET, NOW);
    expect(verifyActivityUndoToken(deleted, "user-1", SECRET, NOW + 1000)).toMatchObject({ restore: [walk], remove: null });

    const merged = createActivityUndoToken({ userId: "user-1", restore: [walk, run], remove: "act-3" }, SECRET, NOW);
    expect(verifyActivityUndoToken(merged, "user-1", SECRET, NOW + 1000)).toMatchObject({
      restore: [walk, run],
      remove: "act-3",
    });
  });

  it("rejects another user, an expired token and a tampered body", () => {
    const token = createActivityUndoToken({ userId: "user-1", restore: [walk], remove: null }, SECRET, NOW);
    expect(verifyActivityUndoToken(token, "user-2", SECRET, NOW)).toBeNull();
    expect(verifyActivityUndoToken(token, "user-1", SECRET, NOW + UNDO_TOKEN_TTL_MS + 1)).toBeNull();
    const [body, signature] = token.split(".");
    const tampered = Buffer.from(
      Buffer.from(body, "base64url").toString("utf8").replace('"steps":4200', '"steps":42000'),
    ).toString("base64url");
    expect(verifyActivityUndoToken(`${tampered}.${signature}`, "user-1", SECRET, NOW)).toBeNull();
  });

  it("is never accepted as another kind of token, nor another kind as it", () => {
    const activity = createActivityUndoToken({ userId: "user-1", restore: [walk], remove: null }, SECRET, NOW);
    expect(verifyWaterUndoToken(activity, "user-1", SECRET, NOW)).toBeNull();
    expect(verifyUndoToken(activity, "user-1", SECRET, NOW)).toBeNull();

    const water = createWaterUndoToken(
      {
        userId: "user-1",
        water: { id: "w1", logDate: "2026-12-13", amountMl: 250, loggedAt: walk.createdAt, createdAt: walk.createdAt },
      },
      SECRET,
      NOW,
    );
    expect(verifyActivityUndoToken(water, "user-1", SECRET, NOW)).toBeNull();
    expect(verifyActivityUndoToken(createUndoToken(input, SECRET, NOW), "user-1", SECRET, NOW)).toBeNull();
  });
});

describe("activity undo tokens and the time done", () => {
  const entry: DeletedActivity = {
    id: "act-1",
    logDate: "2026-12-16",
    type: "walking",
    steps: 1000,
    durationMin: null,
    distanceKm: null,
    intensity: "moderate",
    caloriesBurned: null,
    caloriesBurnedManual: false,
    notes: null,
    createdAt: "2026-12-16T08:00:00.000Z",
    updatedAt: "2026-12-16T08:00:00.000Z",
  };
  const roundTrip = (row: DeletedActivity) => {
    const token = createActivityUndoToken({ userId: "user-1", restore: [row], remove: null }, SECRET, 0);
    return verifyActivityUndoToken(token, "user-1", SECRET, 1)?.restore[0];
  };

  it("keeps it, and still accepts a row without one", () => {
    expect(roundTrip({ ...entry, loggedAt: "2026-12-16T07:30:00.000Z" })?.loggedAt).toBe("2026-12-16T07:30:00.000Z");
    expect(roundTrip({ ...entry, loggedAt: null })?.loggedAt).toBeNull();
    expect(roundTrip(entry)).toEqual(entry);
  });
});
