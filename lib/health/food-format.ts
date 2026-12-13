import { roundNutrient } from "./calculations";
import type { FoodBaseUnit } from "./constants";
import type { NutrientKey } from "./nutrients";

// Display helpers for foods. Rounding is display-only: whole kcal, one decimal
// for grams (spec 4 HT-FOOD-06).

const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function formatNutrientValue(key: NutrientKey, value: number): string {
  return decimal.format(roundNutrient(key, value));
}

export function formatKcal(value: number): string {
  return `${formatNutrientValue("calories", value)} kcal`;
}

export function formatGrams(value: number): string {
  return `${formatNutrientValue("proteinG", value)} g`;
}

// "297 kcal / 100 g"
export function kcalPer100(calories: number, baseUnit: FoodBaseUnit): string {
  return `${formatKcal(calories)} / 100 ${baseUnit}`;
}

// "1 roti · 40 g", "40 g piece", or null without a serving size.
export function servingHint(food: {
  servingLabel: string | null;
  servingSizeG: number | null;
  baseUnit: FoodBaseUnit;
}): string | null {
  if (!food.servingSizeG) return food.servingLabel;
  const size = `${decimal.format(food.servingSizeG)} ${food.baseUnit}`;
  return food.servingLabel ? `${food.servingLabel} · ${size}` : `1 piece · ${size}`;
}
