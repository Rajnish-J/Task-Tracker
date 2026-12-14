// The nutrient catalog shared by the food importer, the food schema, the
// quantity calculator and the UI. Order matches the FoodItem/FoodEntry columns.
//
// Catalog values are per 100 g (baseUnit "g") or per 100 ml (baseUnit "ml").
// Each nutrient is stored in the unit its column name ends with: vitamin C is
// stored in mg (vitaminCMg), the other vitamins in mcg, minerals in mg.

export const NUTRIENT_KEYS = [
  "calories",
  "proteinG",
  "carbsG",
  "sugarG",
  "fatG",
  "saturatedFatG",
  "transFatG",
  "fiberG",
  "sodiumMg",
  "potassiumMg",
  "calciumMg",
  "ironMg",
  "magnesiumMg",
  "zincMg",
  "vitaminAMcg",
  "vitaminCMg",
  "vitaminDMcg",
  "vitaminB12Mcg",
  "folateMcg",
] as const;

export type NutrientKey = (typeof NUTRIENT_KEYS)[number];
export type Nutrients = Record<NutrientKey, number>;

// Mass units a source file may use for a nutrient column.
export const MASS_UNIT_VALUES = ["g", "mg", "mcg"] as const;
export type MassUnit = (typeof MASS_UNIT_VALUES)[number];
export type NutrientUnit = "kcal" | MassUnit;

export type NutrientInfo = {
  label: string;
  unit: NutrientUnit;
  // Canonical import column (spec 4 §2).
  importKey: string;
  // Upper bound per 100 base units; values above it are rejected as implausible.
  max: number;
  // Minerals and vitamins: the import screen offers a unit choice when a column
  // has no unit suffix.
  micro: boolean;
};

export const NUTRIENTS: Record<NutrientKey, NutrientInfo> = {
  calories: { label: "Calories", unit: "kcal", importKey: "calories", max: 900, micro: false },
  proteinG: { label: "Protein", unit: "g", importKey: "protein", max: 100, micro: false },
  carbsG: { label: "Carbs", unit: "g", importKey: "carbs", max: 100, micro: false },
  sugarG: { label: "Sugar", unit: "g", importKey: "sugar", max: 100, micro: false },
  fatG: { label: "Fat", unit: "g", importKey: "fat", max: 100, micro: false },
  saturatedFatG: { label: "Saturated fat", unit: "g", importKey: "saturated_fat", max: 100, micro: false },
  transFatG: { label: "Trans fat", unit: "g", importKey: "trans_fat", max: 100, micro: false },
  fiberG: { label: "Fiber", unit: "g", importKey: "fiber", max: 100, micro: false },
  sodiumMg: { label: "Sodium", unit: "mg", importKey: "sodium", max: 50000, micro: true },
  potassiumMg: { label: "Potassium", unit: "mg", importKey: "potassium", max: 10000, micro: true },
  calciumMg: { label: "Calcium", unit: "mg", importKey: "calcium", max: 5000, micro: true },
  ironMg: { label: "Iron", unit: "mg", importKey: "iron", max: 500, micro: true },
  magnesiumMg: { label: "Magnesium", unit: "mg", importKey: "magnesium", max: 2000, micro: true },
  zincMg: { label: "Zinc", unit: "mg", importKey: "zinc", max: 200, micro: true },
  vitaminAMcg: { label: "Vitamin A", unit: "mcg", importKey: "vitamin_a", max: 50000, micro: true },
  vitaminCMg: { label: "Vitamin C", unit: "mg", importKey: "vitamin_c", max: 5000, micro: true },
  vitaminDMcg: { label: "Vitamin D", unit: "mcg", importKey: "vitamin_d", max: 1000, micro: true },
  vitaminB12Mcg: { label: "Vitamin B12", unit: "mcg", importKey: "vitamin_b12", max: 1000, micro: true },
  folateMcg: { label: "Folate", unit: "mcg", importKey: "folate", max: 10000, micro: true },
};

const GRAMS_PER_UNIT: Record<MassUnit, number> = { g: 1, mg: 1e-3, mcg: 1e-6 };

// Converts a mass between units, rounded to 6 significant digits so
// 0.1 mg → 100 mcg doesn't come out as 100.00000000000001.
export function convertMass(value: number, from: MassUnit, to: MassUnit): number {
  if (from === to) return value;
  return Number(((value * GRAMS_PER_UNIT[from]) / GRAMS_PER_UNIT[to]).toPrecision(6));
}

export function zeroNutrients(): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, 0])) as Nutrients;
}

// The nutrients a food has real data for, in NUTRIENT_KEYS order. A stored
// list of null (rows from before providedNutrients existed) means all of them.
export function providedNutrientKeys(stored: readonly string[] | null | undefined): NutrientKey[] {
  if (!stored) return [...NUTRIENT_KEYS];
  return NUTRIENT_KEYS.filter((key) => key === "calories" || stored.includes(key));
}

export function pickNutrients(source: Partial<Record<NutrientKey, number | null | undefined>>): Nutrients {
  return Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, source[key] ?? 0])) as Nutrients;
}
