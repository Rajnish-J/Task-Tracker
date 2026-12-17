import { FOOD_BASE_UNIT_VALUES, FOOD_CATEGORY_VALUES, FOOD_DIET_VALUES } from "@/lib/health/constants";
import type { FoodDetail } from "@/lib/health/data";
import { NUTRIENT_KEYS, NUTRIENTS, type NutrientKey } from "@/lib/health/nutrients";
import { parseFoodForm, toFieldErrors, type FieldErrors } from "@/lib/health/validation";

export { NUTRIENT_KEYS, NUTRIENTS };
export const CORE_NUTRIENTS: NutrientKey[] = ["calories", "proteinG", "carbsG", "sugarG", "fatG", "fiberG"];
export const MORE_NUTRIENTS = NUTRIENT_KEYS.filter((k) => !CORE_NUTRIENTS.includes(k));

export type FoodFormValues = {
  name: string; brand: string; category: string; baseUnit: string; diet: string;
  servingLabel: string; servingAmountG: string; aliases: string;
} & Record<NutrientKey, string>;

export function emptyFood(): FoodFormValues {
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((k) => [k, ""])) as Record<NutrientKey, string>;
  return { name: "", brand: "", category: FOOD_CATEGORY_VALUES.includes("other" as never) ? "other" : FOOD_CATEGORY_VALUES[0], baseUnit: FOOD_BASE_UNIT_VALUES[0], diet: "", servingLabel: "", servingAmountG: "", aliases: "", ...nutrients };
}

// Prefill for editing: every nutrient the food has real data for, per 100 g/ml.
export function foodFromDetail(f: FoodDetail): FoodFormValues {
  const v = emptyFood();
  const first = f.servings[0];
  v.name = f.name; v.brand = f.brand ?? ""; v.category = f.category; v.baseUnit = f.baseUnit; v.diet = f.diet ?? "";
  v.servingLabel = first?.label ?? f.servingLabel ?? "";
  v.servingAmountG = String(first?.amountG ?? f.servingSizeG ?? "");
  v.aliases = f.aliases.join(", ");
  for (const k of NUTRIENT_KEYS) v[k] = f.providedNutrients.includes(k) ? String(f.nutrients[k]) : "";
  return v;
}

// The body the API takes: the same strings the web form posts, so one parser decides what is valid.
export function foodBody(v: FoodFormValues) {
  const hasServing = v.servingLabel.trim() !== "" || v.servingAmountG.trim() !== "";
  return {
    ...v,
    servings: JSON.stringify(hasServing ? [{ label: v.servingLabel, amountG: v.servingAmountG }] : []),
  };
}

export function validateFood(v: FoodFormValues): FieldErrors {
  const r = parseFoodForm(foodBody(v));
  return r.success ? {} : toFieldErrors(r.error);
}

export const DIET_OPTIONS = [{ value: "", label: "Not set" }, ...FOOD_DIET_VALUES.map((d) => ({ value: d as string, label: d === "veg" ? "Veg" : "Non-veg" }))];

// Which scope chips the browser offers, mapped to the API's `scope`.
export const SCOPE_OPTIONS = [
  { value: "all", label: "All" },
  { value: "custom", label: "My foods" },
  { value: "catalog", label: "Catalog" },
] as const;

export const nextPage = (p: { page: number; pageCount: number }) => (p.page < p.pageCount ? p.page + 1 : undefined);
