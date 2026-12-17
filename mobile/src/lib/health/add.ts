import { WATER_PRESETS_ML, type FoodEntryUnit, type MealType } from "@/lib/health/constants";
import { scaleNutrients } from "@/lib/health/calculations";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import type { MealForEdit } from "@/lib/health/nutrition";

export const WATER_PRESETS = WATER_PRESETS_ML;

// One food in the composer. `quantity` is the typed text so partial input survives.
export type MealRow = { key: string; food: FoodSearchResult; quantity: string; unit: FoodEntryUnit };

let counter = 0;
export const newKey = () => `row-${++counter}`;

// A food with a named piece is logged by the piece, anything else by its base unit.
export const defaultUnit = (food: FoodSearchResult): FoodEntryUnit => (food.servingSizeG ? "piece" : food.baseUnit);
export const defaultQuantity = (food: FoodSearchResult) => (food.servingSizeG ? "1" : "100");

export function rowFor(food: FoodSearchResult): MealRow {
  const last = food.lastUsed;
  return { key: newKey(), food, quantity: last ? String(last.quantity) : defaultQuantity(food), unit: last?.unit ?? defaultUnit(food) };
}

export const unitOptions = (food: FoodSearchResult): FoodEntryUnit[] => (food.servingSizeG ? [food.baseUnit, "piece"] : [food.baseUnit]);

// Calories for the row, scaled the way the server will; null while the quantity is invalid.
export function rowCalories(row: MealRow): number | null {
  const r = scaleNutrients(row.food as never, Number(row.quantity), row.unit);
  return r.ok ? Math.round((r as { calories: number }).calories) : null;
}

export const mealCalories = (rows: MealRow[]) => rows.reduce((sum, r) => sum + (rowCalories(r) ?? 0), 0);

// "Repeat last meal": the rows of an earlier meal whose food is still in the catalog.
export function rowsFromMeal(meal: MealForEdit): { rows: MealRow[]; skipped: number } {
  const rows = meal.entries.flatMap((e) => (e.food ? [{ key: newKey(), food: e.food, quantity: String(e.quantity), unit: e.unit }] : []));
  return { rows, skipped: meal.entries.length - rows.length };
}

export function mealPayload(p: { logDate: string; time: string; mealType: MealType; notes: string; rows: MealRow[] }) {
  return {
    logDate: p.logDate,
    time: p.time || undefined,
    mealType: p.mealType,
    notes: p.notes,
    entries: p.rows.map((r) => ({ foodItemId: r.food.id, quantity: Number(r.quantity), unit: r.unit })),
  };
}

export const waterPayload = (logDate: string, time: string, amountMl: number) => ({ logDate, time: time || undefined, amountMl });
