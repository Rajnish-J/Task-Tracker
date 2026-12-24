import type { FoodItem } from "@/lib/db/health-schema";

import type { NormalizedFoodRow } from "./food-import";
import { NUTRIENT_KEYS, providedNutrientKeys, type NutrientKey, type Nutrients } from "./nutrients";
import { foodItemSchema } from "./validation";

// Compares the Indian foods dataset with the global catalog and decides what to
// write (scripts/seed-indian-foods.ts). Pure: no database or network access.
//
// The catalog wins: a food that is already there is reported, never
// overwritten. The only exceptions are PREFERRED_ROWS and nutrients the
// catalog row has no data for.

// Dataset rows whose names normalize to the same key as another row but whose
// values are closer to the product's label. The importer keeps the last row
// with a given name, which for these is the less accurate one.
export const PREFERRED_ROWS: readonly { id: string; replaces: string; reason: string }[] = [
  {
    id: "pintola-all-natural-peanut-butter-creamy-100g",
    replaces: "pintola-all-natural-peanut-butter-creamy",
    reason: "Carbs, fat and calories are closer to the label values listed for Pintola All Natural.",
  },
  {
    id: "ritebite-max-protein-choco-almond",
    replaces: "ritebite-max-protein-bar-choco-almond-100g",
    reason: "30 g protein fits the RiteBite bars on sale; none lists 40 g per 100 g.",
  },
];

// Drops the rows PREFERRED_ROWS replaces, as long as the preferred row is there.
export function dropReplacedRows<T extends { id?: unknown }>(rows: readonly T[]): T[] {
  const ids = new Set(rows.map((row) => row.id));
  const replaced = new Set<unknown>(PREFERRED_ROWS.filter((row) => ids.has(row.id)).map((row) => row.replaces));
  return rows.filter((row) => !replaced.has(row.id));
}

export type FieldDifference = { field: string; catalog: unknown; dataset: unknown };
export type FoodMatch = { row: NormalizedFoodRow; existing: FoodItem; differences: FieldDifference[] };

export type FoodSyncPlan = {
  // Not in the catalog yet.
  added: NormalizedFoodRow[];
  // In the catalog with the same values.
  same: FoodMatch[];
  // In the catalog with other values; reported, not written.
  different: FoodMatch[];
  // Corrected by someone in the app; never written.
  edited: FoodMatch[];
  // The catalog holds the row a PREFERRED_ROWS entry replaces.
  switched: FoodMatch[];
};

export function foodKey(food: { nameNormalized: string; brand: string | null }): string {
  return `${food.nameNormalized}\u0000${food.brand ?? ""}`;
}

// `existing` must be the global catalog only, not users' custom foods.
export function planFoodSync(rows: readonly NormalizedFoodRow[], existing: readonly FoodItem[]): FoodSyncPlan {
  const byKey = new Map(existing.map((food) => [foodKey(food), food]));
  // A food renamed in the app keeps its source reference, so it is still found
  // here instead of being added again under its old name.
  const editedByRef = new Map(
    existing
      .filter((food) => food.editedAt && food.sourceRef)
      .map((food) => [`${food.source}\u0000${food.sourceRef}`, food]),
  );

  const plan: FoodSyncPlan = { added: [], same: [], different: [], edited: [], switched: [] };
  for (const row of rows) {
    const found = byKey.get(foodKey(row)) ?? editedByRef.get(`${row.source}\u0000${row.sourceRef}`);
    if (!found) {
      plan.added.push(row);
      continue;
    }
    const match = { row, existing: found, differences: compareFood(row, found) };
    if (found.editedAt) plan.edited.push(match);
    else if (PREFERRED_ROWS.some((entry) => entry.id === row.sourceRef && entry.replaces === found.sourceRef)) {
      plan.switched.push(match);
    } else if (match.differences.length > 0) plan.different.push(match);
    else plan.same.push(match);
  }
  return plan;
}

// Only nutrients the dataset gives a value for are compared, so extra
// nutrients in the catalog don't count as differences.
export function compareFood(row: NormalizedFoodRow, existing: FoodItem): FieldDifference[] {
  const differences: FieldDifference[] = [];
  const add = (field: string, catalog: unknown, dataset: unknown) => differences.push({ field, catalog, dataset });

  for (const key of providedNutrientKeys(row.providedNutrients)) {
    if (!sameNumber(existing[key], row[key])) add(key, existing[key], row[key]);
  }
  for (const field of ["name", "category", "diet", "baseUnit"] as const) {
    if (existing[field] !== row[field]) add(field, existing[field], row[field]);
  }
  const portions = (food: Pick<FoodItem, "servings">) =>
    (food.servings ?? []).map((serving) => `${serving.label}=${serving.amountG}`).join(" | ");
  if (portions(existing) !== portions(row)) add("servings", portions(existing), portions(row));
  return differences;
}

// The columns are 4-byte reals, so compare at that precision.
function sameNumber(a: number, b: number): boolean {
  return Math.fround(a) === Math.fround(b);
}

// Nutrients `older` has a value for and the catalog row has no data for. Never
// returns a nutrient the row already has, nor one that would make the row
// invalid (more sugar than carbs, for example). An older 0 is left out: in the
// sample file it can mean "not measured".
export function missingNutrientFill(existing: FoodItem, older: Nutrients): Partial<Nutrients> {
  const provided = new Set<NutrientKey>(providedNutrientKeys(existing.providedNutrients));
  const fill: Partial<Nutrients> = {};
  for (const key of NUTRIENT_KEYS) {
    if (provided.has(key) || !(older[key] > 0)) continue;
    const candidate = { ...fill, [key]: older[key] };
    if (foodItemSchema.safeParse({ ...existing, aliases: existing.aliases ?? [], ...candidate }).success) {
      fill[key] = older[key];
    }
  }
  return fill;
}
