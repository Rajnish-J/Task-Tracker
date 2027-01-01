import { HEALTH_LIMITS, type FoodBaseUnit } from "./constants";
import type { FoodSearchResult } from "./food-ranking";
import { normalizeFoodName } from "./food-text";
import { NUTRIENTS, type NutrientKey } from "./nutrients";
import { foodItemSchema, toFieldErrors, type FieldErrors, type FoodItemValues } from "./validation";

// Quick-add foods: a food that isn't in the catalog, typed in from a pack or
// a web search while logging a meal. It is logged without a catalog row, and
// the user decides afterwards whether to keep it as one of their own foods.
// Pure, so the dialog, the server and the unit tests share it.

export const QUICK_NUTRIENTS = ["calories", "proteinG", "carbsG", "sugarG", "fatG", "fiberG"] as const satisfies readonly NutrientKey[];
type QuickNutrient = (typeof QUICK_NUTRIENTS)[number];

// per100: a pack's "per 100 g" column. serving: the values of one serving.
export const QUICK_BASIS_VALUES = ["per100", "serving"] as const;
export type QuickBasis = (typeof QUICK_BASIS_VALUES)[number];

export type QuickFoodInput = {
  name: string;
  basis: QuickBasis;
  baseUnit: FoodBaseUnit;
  // Grams or ml in one serving; may be blank.
  servingSize: string;
} & Partial<Record<QuickNutrient, string>>;

export type QuickFoodResult = { ok: true; food: FoodItemValues } | { ok: false; fieldErrors: FieldErrors };

export const QUICK_SERVING_LABEL = "1 serving";

const DEFAULT_SERVING = 100;

// The weight to assume for a serving the user didn't weigh: 100, or as much
// as the food needs to hold these calories (pure fat is 9 kcal/g) and macros.
function assumedServingSize(values: Partial<Record<QuickNutrient, number>>): number {
  const macros = (values.proteinG ?? 0) + (values.carbsG ?? 0) + (values.fatG ?? 0);
  return Math.ceil(
    Math.max(DEFAULT_SERVING, ((values.calories ?? 0) * 100) / NUTRIENTS.calories.max, macros, values.fiberG ?? 0),
  );
}

// The form as a food with values per 100 base units, like every catalog row,
// checked by the same schema the server uses.
export function buildQuickFood(input: QuickFoodInput): QuickFoodResult {
  const errors: FieldErrors = {};
  const entered: Partial<Record<QuickNutrient, number>> = {};
  for (const key of QUICK_NUTRIENTS) {
    const text = (input[key] ?? "").trim();
    if (text === "") {
      if (key === "calories") errors.calories = "Calories are required.";
      continue;
    }
    const value = Number(text);
    if (!Number.isFinite(value) || value < 0) errors[key] = `Enter ${NUTRIENTS[key].label.toLowerCase()} as 0 or more.`;
    else entered[key] = value;
  }

  const { min, max } = HEALTH_LIMITS.food.servingSize;
  const sizeText = input.servingSize.trim();
  let servingSize: number | null = null;
  if (sizeText !== "") {
    servingSize = Number(sizeText);
    if (!Number.isFinite(servingSize) || servingSize < min || servingSize > max) {
      errors.servingSize = `Enter a weight from ${min} to ${max.toLocaleString("en-US")} ${input.baseUnit}, or leave it blank.`;
    }
  }
  if (normalizeFoodName(input.name).length === 0) errors.name = "Name needs at least one letter or digit.";
  if (Object.keys(errors).length > 0) return { ok: false, fieldErrors: errors };

  const perServing = input.basis === "serving";
  if (perServing && servingSize === null) servingSize = assumedServingSize(entered);
  const factor = perServing ? 100 / (servingSize as number) : 1;
  // Rounded so a saved food doesn't show 262.3529411764706 when edited.
  const per100 = Object.fromEntries(
    Object.entries(entered).map(([key, value]) => [key, Number((value * factor).toFixed(4))]),
  );

  const parsed = foodItemSchema.safeParse({
    name: input.name,
    baseUnit: input.baseUnit,
    ...per100,
    servingLabel: servingSize === null ? null : QUICK_SERVING_LABEL,
    servingSizeG: servingSize,
    servings: servingSize === null ? null : [{ label: QUICK_SERVING_LABEL, amountG: servingSize }],
    providedNutrients: Object.keys(entered),
  });
  if (parsed.success) return { ok: true, food: parsed.data };

  const fieldErrors = toFieldErrors(parsed.error);
  // The schema speaks per 100 g; the user typed a serving.
  if (perServing) {
    for (const key of QUICK_NUTRIENTS) {
      if ((per100[key] ?? 0) > NUTRIENTS[key].max) {
        fieldErrors[key] = `That's too much for ${servingSize} ${input.baseUnit}. Check the serving weight.`;
      }
    }
    if (fieldErrors.servingSizeG) fieldErrors.calories ??= "These amounts are too large for one serving.";
  }
  return { ok: false, fieldErrors };
}

// The composer's stand-in for a food with no catalog row, so the quantity
// input and the totals treat it like any other.
export function quickFoodResult(food: FoodItemValues, key: string): FoodSearchResult {
  return {
    id: `quick:${key}`,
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
    isCustom: false,
    diet: food.diet,
    servings: food.servings,
  };
}

// What identifies an entry's food in the duplicate-submit guard. Entries with
// no catalog row go by name; otherwise two quick foods would look the same.
export function entryFoodKey(entry: { foodItemId?: string | null; foodName?: string | null }): string {
  return entry.foodItemId ?? `name:${normalizeFoodName(entry.foodName ?? "")}`;
}

export type QuickEntry = { rowId: string; entryId: string };
