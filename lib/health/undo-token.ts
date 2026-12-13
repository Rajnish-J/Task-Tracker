import { createHmac, timingSafeEqual } from "node:crypto";

import { FOOD_ENTRY_UNIT_VALUES, MEAL_TYPE_VALUES, type FoodEntryUnit, type MealType } from "./constants";
import { NUTRIENT_KEYS, type Nutrients } from "./nutrients";

// Signed "undo" tokens for a deleted food entry (spec 5 HT-NUTRI-06) and a
// deleted drink (spec 6 HT-WATER-04).
//
// Deleting a row returns its exact contents sealed with an HMAC. Undo sends
// the token back and the server re-inserts that row, with its original id, so
// a repeated undo is a no-op. The signature means the browser can hold the
// row without being able to change a single value: not a nutrient, and not a
// drink's amount, date or time. For food that also covers entries whose food
// has since left the catalog, which can't be recomputed. Tokens are bound to
// one user and expire after two minutes; the toast offers undo for five
// seconds.

export const UNDO_TOKEN_TTL_MS = 2 * 60 * 1000;

export type DeletedEntrySnapshot = Nutrients & {
  id: string;
  foodItemId: string | null;
  foodName: string;
  brand: string | null;
  quantity: number;
  unit: FoodEntryUnit;
  quantityInBase: number;
  createdAt: string;
};

export type DeletedEntryMeal = {
  id: string;
  logDate: string;
  mealType: MealType;
  notes: string | null;
};

export type UndoPayload = {
  v: 1;
  userId: string;
  expiresAt: number;
  entry: DeletedEntrySnapshot;
  meal: DeletedEntryMeal;
};

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function undoSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set; undo tokens can't be signed.");
  return secret;
}

// Seals any JSON payload as `body.signature`.
function seal(payload: object, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

// The parsed payload when the signature matches and it belongs to `userId`
// and hasn't expired; null otherwise. Callers check the payload's shape.
function open(token: unknown, userId: string, secret: string, now: number): Record<string, unknown> | null {
  if (typeof token !== "string" || token.length > 8192) return null;
  const [body, signature, extra] = token.split(".");
  if (!body || !signature || extra !== undefined) return null;

  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  let payload: unknown;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof payload !== "object" || payload === null) return null;
  const candidate = payload as Record<string, unknown>;
  if (candidate.v !== 1 || candidate.userId !== userId) return null;
  if (typeof candidate.expiresAt !== "number" || candidate.expiresAt < now) return null;
  return candidate;
}

export function createUndoToken(
  input: Omit<UndoPayload, "v" | "expiresAt">,
  secret: string,
  now: number = Date.now(),
): string {
  const payload: UndoPayload = { v: 1, expiresAt: now + UNDO_TOKEN_TTL_MS, ...input };
  return seal(payload, secret);
}

function isSnapshot(value: unknown): value is DeletedEntrySnapshot {
  if (typeof value !== "object" || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === "string" &&
    (entry.foodItemId === null || typeof entry.foodItemId === "string") &&
    typeof entry.foodName === "string" &&
    (entry.brand === null || typeof entry.brand === "string") &&
    typeof entry.quantity === "number" &&
    (FOOD_ENTRY_UNIT_VALUES as readonly unknown[]).includes(entry.unit) &&
    typeof entry.quantityInBase === "number" &&
    typeof entry.createdAt === "string" &&
    NUTRIENT_KEYS.every((key) => typeof entry[key] === "number")
  );
}

function isMeal(value: unknown): value is DeletedEntryMeal {
  if (typeof value !== "object" || value === null) return false;
  const meal = value as Record<string, unknown>;
  return (
    typeof meal.id === "string" &&
    typeof meal.logDate === "string" &&
    (MEAL_TYPE_VALUES as readonly unknown[]).includes(meal.mealType) &&
    (meal.notes === null || typeof meal.notes === "string")
  );
}

// The payload, or null when the token is malformed, tampered with, expired or
// belongs to someone else.
export function verifyUndoToken(
  token: unknown,
  userId: string,
  secret: string,
  now: number = Date.now(),
): UndoPayload | null {
  const candidate = open(token, userId, secret, now);
  if (!candidate || !isSnapshot(candidate.entry) || !isMeal(candidate.meal)) return null;
  return candidate as unknown as UndoPayload;
}

// ---------------------------------------------------------------------------
// Water (spec 6 HT-WATER-04)
// ---------------------------------------------------------------------------

export type DeletedWater = {
  id: string;
  logDate: string;
  amountMl: number;
  // ISO timestamps.
  loggedAt: string;
  createdAt: string;
};

export type WaterUndoPayload = {
  v: 1;
  kind: "water";
  userId: string;
  expiresAt: number;
  water: DeletedWater;
};

function isDeletedWater(value: unknown): value is DeletedWater {
  if (typeof value !== "object" || value === null) return false;
  const water = value as Record<string, unknown>;
  return (
    typeof water.id === "string" &&
    typeof water.logDate === "string" &&
    typeof water.amountMl === "number" &&
    Number.isInteger(water.amountMl) &&
    typeof water.loggedAt === "string" &&
    typeof water.createdAt === "string"
  );
}

export function createWaterUndoToken(
  input: { userId: string; water: DeletedWater },
  secret: string,
  now: number = Date.now(),
): string {
  const payload: WaterUndoPayload = { v: 1, kind: "water", expiresAt: now + UNDO_TOKEN_TTL_MS, ...input };
  return seal(payload, secret);
}

export function verifyWaterUndoToken(
  token: unknown,
  userId: string,
  secret: string,
  now: number = Date.now(),
): WaterUndoPayload | null {
  const candidate = open(token, userId, secret, now);
  if (!candidate || candidate.kind !== "water" || !isDeletedWater(candidate.water)) return null;
  return candidate as unknown as WaterUndoPayload;
}
