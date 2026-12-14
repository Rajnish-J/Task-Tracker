import {
  FOOD_CATEGORY_VALUES,
  HEALTH_LIMITS,
  type FoodBaseUnit,
  type FoodCategory,
  type FoodDiet,
  type FoodImportFormat,
  type FoodServing,
} from "./constants";
import { parseCsv } from "./csv";
import { buildFoodSearchText, normalizeFoodName, pieceLabel } from "./food-text";
import {
  convertMass,
  MASS_UNIT_VALUES,
  NUTRIENT_KEYS,
  NUTRIENTS,
  type MassUnit,
  type NutrientKey,
  type Nutrients,
} from "./nutrients";
import { foodItemSchema, hasAllZeroNutrients } from "./validation";

// Food import parser (spec 4 HT-FOOD-01). Turns a CSV or JSON file, in
// whatever shape it was downloaded, into validated FoodItem rows with nutrients
// per 100 g/ml. Pure: no database, React or Next imports, so the same code runs
// in the in-app preview, the commit action and the CLI script.
//
// The pipeline is header normalization (synonyms and unit suffixes) → value
// normalization (blanks, trace, units) → foodItemSchema → dedupe by
// (nameNormalized, brand), where the last row in the file wins.

const FOOD = HEALTH_LIMITS.food;

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type SourceUnitHints = Partial<Record<NutrientKey, MassUnit>>;

export type ImportIssue = {
  // 1-based CSV line or JSON item number; 0 for problems with the whole file.
  row: number;
  field?: string;
  message: string;
};

export type NormalizedFoodRow = Nutrients & {
  row: number;
  name: string;
  nameNormalized: string;
  brand: string | null;
  category: FoodCategory;
  cuisine: string;
  baseUnit: FoodBaseUnit;
  servingLabel: string | null;
  servingSizeG: number | null;
  source: string | null;
  sourceRef: string | null;
  isVerified: boolean;
  aliases: string[];
  diet: FoodDiet | null;
  servings: FoodServing[] | null;
  // Nutrients the row gave a value for; null = all of them.
  providedNutrients: NutrientKey[] | null;
  searchText: string;
};

export type FoodImportSummary = {
  // Data rows read from the file (blank lines excluded).
  totalRows: number;
  // Rows that will be written (after dropping earlier duplicates).
  validRows: number;
  errorRows: number;
  // Earlier rows replaced by a later row with the same name and brand.
  duplicateRows: number;
  warningRows: number;
  // Recognized columns, as canonical import keys.
  columns: string[];
  // Columns that were ignored.
  unknownColumns: string[];
  // Micronutrient columns with no unit suffix: their unit came from the hints
  // (or the default), and the import screen lets the user change it.
  unitlessColumns: NutrientKey[];
};

export type FoodImportResult = {
  rows: NormalizedFoodRow[];
  errors: ImportIssue[];
  warnings: ImportIssue[];
  summary: FoodImportSummary;
};

export type FoodImportOptions = {
  sourceUnitHints?: SourceUnitHints;
  // Rows without a source get this one.
  defaultSource?: string | null;
  maxBytes?: number;
  maxRows?: number;
};

// ---------------------------------------------------------------------------
// Headers
// ---------------------------------------------------------------------------

type FieldKey =
  | "name"
  | "brand"
  | "category"
  | "cuisine"
  | "baseUnit"
  | "servingLabel"
  | "servingSize"
  | "aliases"
  | "source"
  | "sourceRef"
  | "isVerified"
  | "diet"
  | "servings"
  | "localName"
  | "externalId"
  | NutrientKey;

// Canonical import key for every field (the spec's CSV header names).
const FIELD_IMPORT_KEYS: Record<FieldKey, string> = {
  name: "name",
  brand: "brand",
  category: "category",
  cuisine: "cuisine",
  baseUnit: "base_unit",
  servingLabel: "serving_label",
  servingSize: "serving_size",
  aliases: "aliases",
  source: "source",
  sourceRef: "source_ref",
  isVerified: "is_verified",
  diet: "diet",
  servings: "servings",
  localName: "local_name",
  externalId: "external_id",
  ...(Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, NUTRIENTS[key].importKey])) as Record<NutrientKey, string>),
};

// Normalized header → field. Canonical keys are included automatically.
const HEADER_SYNONYMS: Record<string, FieldKey> = {
  food: "name",
  food_name: "name",
  item: "name",
  item_name: "name",
  dish: "name",
  dish_name: "name",
  brand_name: "brand",
  manufacturer: "brand",
  food_group: "category",
  group: "category",
  type: "category",
  region: "cuisine",
  unit: "baseUnit",
  measure: "baseUnit",
  serving: "servingLabel",
  serving_description: "servingLabel",
  portion: "servingLabel",
  serving_weight: "servingSize",
  piece_weight: "servingSize",
  serving_g: "servingSize",
  portion_size: "servingSize",
  alias: "aliases",
  other_names: "aliases",
  also_known_as: "aliases",
  synonyms: "aliases",
  local_names: "aliases",
  data_source: "source",
  reference: "sourceRef",
  ref: "sourceRef",
  source_reference: "sourceRef",
  verified: "isVerified",
  veg_non_veg: "diet",
  veg_nonveg: "diet",
  food_type: "diet",
  vegetarian: "diet",
  portions: "servings",
  serving_sizes: "servings",
  hindi_name: "localName",
  hindiname: "localName",
  localname: "localName",
  regional_name: "localName",
  native_name: "localName",
  id: "externalId",
  food_id: "externalId",
  food_code: "externalId",
  code: "externalId",
  energy_kcal: "calories",
  kcal: "calories",
  energy: "calories",
  calorie: "calories",
  protein_g: "proteinG",
  protein_grams: "proteinG",
  proteins: "proteinG",
  carbohydrates: "carbsG",
  carbohydrate: "carbsG",
  carbs_g: "carbsG",
  total_carbohydrate: "carbsG",
  total_carbohydrates: "carbsG",
  sugars: "sugarG",
  total_sugar: "sugarG",
  total_sugars: "sugarG",
  total_fat: "fatG",
  fat_g: "fatG",
  fats: "fatG",
  total_lipid: "fatG",
  sat_fat: "saturatedFatG",
  saturated: "saturatedFatG",
  saturated_fatty_acids: "saturatedFatG",
  sfa: "saturatedFatG",
  trans: "transFatG",
  trans_fatty_acids: "transFatG",
  dietary_fiber: "fiberG",
  fibre: "fiberG",
  dietary_fibre: "fiberG",
  total_dietary_fiber: "fiberG",
  sodium_mg: "sodiumMg",
  na: "sodiumMg",
  k: "potassiumMg",
  ca: "calciumMg",
  fe: "ironMg",
  zn: "zincMg",
  vit_a: "vitaminAMcg",
  vitamin_a_rae: "vitaminAMcg",
  vit_c: "vitaminCMg",
  ascorbic_acid: "vitaminCMg",
  vit_d: "vitaminDMcg",
  vit_b12: "vitaminB12Mcg",
  b12: "vitaminB12Mcg",
  cobalamin: "vitaminB12Mcg",
  folic_acid: "folateMcg",
  vitamin_b9: "folateMcg",
  folate_dfe: "folateMcg",
};

for (const [field, importKey] of Object.entries(FIELD_IMPORT_KEYS)) {
  HEADER_SYNONYMS[importKey] = field as FieldKey;
}

type HeaderUnit = MassUnit | "kcal" | "kj";

export type NormalizedHeader =
  | { kind: "field"; field: FieldKey; importKey: string; unit: HeaderUnit | null; raw: string }
  | { kind: "unknown"; key: string; raw: string }
  | { kind: "kilojoules"; key: string; raw: string };

// "Energy (kcal)", "Vitamin A (µg)", "Protein, g per 100 g" → a lowercase
// snake key with the unit suffix split off, mapped through the synonyms.
export function normalizeHeader(raw: string): NormalizedHeader {
  const key = raw
    .replace(/^﻿/, "")
    .toLowerCase()
    .replace(/[µμ]/g, "u")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    // "per 100 g" / "per_100ml" qualifiers say nothing new.
    .replace(/_?per_?100_?(g|ml|gm|gms)?$/, "");

  if (key === "kj" || /(^|_)kj$/.test(key) || key.startsWith("energy_kj")) {
    return { kind: "kilojoules", key, raw };
  }

  const direct = HEADER_SYNONYMS[key];
  if (direct) return { kind: "field", field: direct, importKey: FIELD_IMPORT_KEYS[direct], unit: impliedUnit(key), raw };

  const suffix = key.match(/^(.*?)_(kcal|g|gm|gms|mg|mcg|ug)$/);
  if (suffix) {
    const field = HEADER_SYNONYMS[suffix[1]];
    if (field) {
      return { kind: "field", field, importKey: FIELD_IMPORT_KEYS[field], unit: toHeaderUnit(suffix[2]), raw };
    }
  }
  return { kind: "unknown", key, raw };
}

function toHeaderUnit(suffix: string): HeaderUnit {
  if (suffix === "ug") return "mcg";
  if (suffix === "gm" || suffix === "gms") return "g";
  return suffix as HeaderUnit;
}

// Synonyms that carry their unit, like "sodium_mg" or "energy_kcal".
function impliedUnit(key: string): HeaderUnit | null {
  const match = key.match(/_(kcal|g|mg|mcg|ug)$/);
  return match ? toHeaderUnit(match[1]) : key === "kcal" ? "kcal" : null;
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

const EMPTY_VALUES = new Set(["", "-", "--", "—", "–", "na", "n/a", "nd", "n.d.", "null", "none", "nil"]);
const TRACE_VALUES = new Set(["tr", "tr.", "trace", "traces"]);

type ParsedNumber =
  | { kind: "empty" }
  // `volume` marks "250 ml"-style values, which no nutrient can be.
  | { kind: "number"; value: number; unit: HeaderUnit | null; volume?: true }
  | { kind: "invalid"; text: string };

// "12.5", "1,234.5", "tr", "<0.1", "40 g", "1 kg" → a number and optional unit.
// Trace and below-detection values become 0, not null.
export function parseNumberValue(input: unknown): ParsedNumber {
  if (input === null || input === undefined) return { kind: "empty" };
  if (typeof input === "number") {
    return Number.isFinite(input) ? { kind: "number", value: input, unit: null } : { kind: "invalid", text: String(input) };
  }
  if (typeof input !== "string") return { kind: "invalid", text: JSON.stringify(input) };

  const text = input.trim().toLowerCase();
  if (EMPTY_VALUES.has(text)) return { kind: "empty" };
  if (TRACE_VALUES.has(text) || /^<\s*\d/.test(text)) return { kind: "number", value: 0, unit: null };

  const match = text.match(/^(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?|-?\.\d+)\s*(kcal|g|gm|gms|grams?|kg|mg|mcg|ug|µg|μg|ml|l|litres?|liters?)?$/);
  if (!match) return { kind: "invalid", text: input.trim() };
  const value = Number(match[1].replace(/,/g, ""));
  const unit = match[2];
  if (!unit) return { kind: "number", value, unit: null };
  if (unit === "kg") return { kind: "number", value: value * 1000, unit: "g" };
  if (unit === "l" || unit.startsWith("lit")) return { kind: "number", value: value * 1000, unit: null, volume: true };
  if (unit === "ml") return { kind: "number", value, unit: null, volume: true };
  if (unit === "µg" || unit === "μg") return { kind: "number", value, unit: "mcg" };
  if (unit.startsWith("gram")) return { kind: "number", value, unit: "g" };
  return { kind: "number", value, unit: toHeaderUnit(unit) };
}

// Serving size like "40", "40 g", "1 kg", "250 ml", "1 l" → amount in g/ml and
// the base unit it implies, if any.
export function parseServingSize(input: unknown): { value: number; unit: FoodBaseUnit | null } | "invalid" | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? { value: input, unit: null } : "invalid";
  if (typeof input !== "string") return "invalid";
  const text = input.trim().toLowerCase();
  if (EMPTY_VALUES.has(text)) return null;
  const match = text.match(/^(\d+(?:\.\d+)?|\.\d+)\s*(g|gm|gms|grams?|kg|ml|l|litres?|liters?)?$/);
  if (!match) return "invalid";
  const value = Number(match[1]);
  const unit = match[2];
  if (!unit) return { value, unit: null };
  if (unit === "kg") return { value: value * 1000, unit: "g" };
  if (unit === "ml") return { value, unit: "ml" };
  if (unit === "l" || unit.startsWith("lit")) return { value: value * 1000, unit: "ml" };
  return { value, unit: "g" };
}

const BASE_UNIT_SYNONYMS: Record<string, FoodBaseUnit> = {
  g: "g",
  gm: "g",
  gms: "g",
  gram: "g",
  grams: "g",
  "100g": "g",
  "100 g": "g",
  kg: "g",
  solid: "g",
  ml: "ml",
  "100ml": "ml",
  "100 ml": "ml",
  l: "ml",
  litre: "ml",
  liter: "ml",
  litres: "ml",
  liters: "ml",
  millilitre: "ml",
  milliliter: "ml",
  millilitres: "ml",
  milliliters: "ml",
  liquid: "ml",
};

export function parseBaseUnit(input: unknown): FoodBaseUnit | "invalid" | null {
  if (input === null || input === undefined) return null;
  const text = String(input).trim().toLowerCase();
  if (EMPTY_VALUES.has(text)) return null;
  return BASE_UNIT_SYNONYMS[text] ?? "invalid";
}

const CATEGORY_SYNONYMS: Record<string, FoodCategory> = {
  cereal: "grain",
  cereals: "grain",
  grains: "grain",
  grain_product: "grain",
  bread: "grain",
  breads: "grain",
  rice: "grain",
  millet: "grain",
  millets: "grain",
  dal: "dal_legume",
  dals: "dal_legume",
  pulse: "dal_legume",
  pulses: "dal_legume",
  legume: "dal_legume",
  legumes: "dal_legume",
  lentil: "dal_legume",
  lentils: "dal_legume",
  beans: "dal_legume",
  grain_legumes: "dal_legume",
  veg: "vegetable",
  veggies: "vegetable",
  vegetables: "vegetable",
  greens: "vegetable",
  leafy_vegetables: "vegetable",
  green_leafy_vegetables: "vegetable",
  roots_and_tubers: "vegetable",
  fruits: "fruit",
  milk: "dairy",
  milk_products: "dairy",
  dairy_products: "dairy",
  milk_and_milk_products: "dairy",
  eggs: "egg",
  poultry: "meat",
  chicken: "meat",
  mutton: "meat",
  meats: "meat",
  meat_products: "meat",
  meat_and_poultry: "meat",
  fish: "seafood",
  fish_and_seafood: "seafood",
  shellfish: "seafood",
  marine_fish: "seafood",
  snacks: "snack",
  namkeen: "snack",
  street_food: "snack",
  sweets: "sweet",
  dessert: "sweet",
  desserts: "sweet",
  mithai: "sweet",
  confectionery: "sweet",
  drink: "beverage",
  drinks: "beverage",
  beverages: "beverage",
  fastfood: "fast_food",
  junk_food: "fast_food",
};

// Unknown categories map to "other"; `known` says whether the input was recognized.
export function mapCategory(input: unknown): { category: FoodCategory; known: boolean } {
  if (input === null || input === undefined) return { category: "other", known: true };
  const key = String(input)
    .trim()
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (key === "") return { category: "other", known: true };
  if ((FOOD_CATEGORY_VALUES as readonly string[]).includes(key)) return { category: key as FoodCategory, known: true };
  const mapped = CATEGORY_SYNONYMS[key];
  return mapped ? { category: mapped, known: true } : { category: "other", known: false };
}

// Source categories that say "non-veg dish" or "curry" rather than what the
// food is made of. The food's name (and diet) decides the category instead.
const NAME_INFERRED_CATEGORIES = new Set(["non_veg", "nonveg", "non_vegetarian", "curry", "curries", "main_course", "gravy"]);

const SEAFOOD_WORDS =
  /\b(fish|fishes|prawns?|shrimps?|crabs?|lobsters?|squids?|calamari|octopus|oysters?|clams?|mussels?|scallops?|tuna|salmon|sardines?|mackerel|pomfret|seer|surmai|rohu|hilsa|anchov(y|ies)|kingfish|tilapia|catfish|cod|haddock|pollock|halibut|trout|snapper|mahi|bass|herring|carp|eel|roe|caviar|seafood|meen|chepala|eral|nethili|karimeen|vanjaram|bangda|bombil|nandu|royyalu|jhinga|machli|machhli|crustaceans?|mollusks?)\b/;
const EGG_WORDS = /\b(eggs?|omelet(te)?s?|muttai|mutta|anda|kodi guddu|motte|bhurji)\b/;

// Category for a name-inferred row: seafood, egg or meat for non-veg dishes,
// vegetable for veg curries.
export function inferCategory(name: string, diet: FoodDiet | null, sourceKey: string): FoodCategory {
  const text = name.toLowerCase();
  const nonVeg = diet === "non_veg" || (diet === null && sourceKey.startsWith("non"));
  if (!nonVeg) return "vegetable";
  if (SEAFOOD_WORDS.test(text)) return "seafood";
  if (EGG_WORDS.test(text)) return "egg";
  return "meat";
}

const DIET_SYNONYMS: Record<string, FoodDiet> = {
  veg: "veg",
  vegetarian: "veg",
  pure_veg: "veg",
  v: "veg",
  non_veg: "non_veg",
  nonveg: "non_veg",
  non_vegetarian: "non_veg",
  nv: "non_veg",
};

// "veg", "Non-Veg", "non vegetarian" → a FoodDiet; null when blank.
export function parseDiet(input: unknown): FoodDiet | "invalid" | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "boolean") return input ? "veg" : "non_veg";
  const key = String(input)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (key === "" || EMPTY_VALUES.has(key)) return null;
  return DIET_SYNONYMS[key] ?? "invalid";
}

// Servings as a JSON array of { label, amount } objects (amount may also be
// called amountG, grams, weight or size) or as text "1 idli=40|2 idlis=80".
// Returns the parsed list and the problems found; amounts are in base units.
export function parseServings(input: unknown): { servings: FoodServing[] | null; problems: string[] } {
  if (input === null || input === undefined) return { servings: null, problems: [] };
  const items: { label: unknown; amount: unknown }[] = [];
  if (Array.isArray(input)) {
    for (const item of input) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return { servings: null, problems: ["Each serving must be an object with a label and an amount."] };
      }
      const record = item as Record<string, unknown>;
      items.push({
        label: record.label ?? record.name ?? record.description,
        amount: record.amount ?? record.amountG ?? record.grams ?? record.weight ?? record.size,
      });
    }
  } else if (typeof input === "string") {
    if (EMPTY_VALUES.has(input.trim().toLowerCase())) return { servings: null, problems: [] };
    for (const part of input.split("|")) {
      if (part.trim() === "") continue;
      const at = part.lastIndexOf("=");
      items.push(at === -1 ? { label: part, amount: undefined } : { label: part.slice(0, at), amount: part.slice(at + 1) });
    }
  } else {
    return { servings: null, problems: ["Servings must be a list."] };
  }

  const servings: FoodServing[] = [];
  const problems: string[] = [];
  items.forEach((item, index) => {
    const label = text(item.label);
    const size = parseServingSize(item.amount);
    if (!label) {
      problems.push(`Serving ${index + 1} has no label.`);
      return;
    }
    if (size === null || size === "invalid") {
      problems.push(`Serving "${label}" needs an amount in g or ml.`);
      return;
    }
    servings.push({ label, amountG: size.value });
  });
  return { servings: servings.length > 0 ? servings : null, problems };
}

function parseBoolean(input: unknown): boolean {
  if (typeof input === "boolean") return input;
  if (input === null || input === undefined) return false;
  return ["true", "yes", "y", "1", "verified"].includes(String(input).trim().toLowerCase());
}

function parseAliases(input: unknown): string[] {
  const parts = Array.isArray(input)
    ? input.map(String)
    : input === null || input === undefined
      ? []
      : String(input).split(/[|;]/);
  return parts.map((part) => part.trim()).filter((part) => part.length > 0);
}

// Aliases plus local names, without case-insensitive duplicates or the name itself.
function mergeAliases(name: string, ...lists: string[][]): string[] {
  const seen = new Set([normalizeFoodName(name)]);
  const out: string[] = [];
  for (const alias of lists.flat()) {
    const key = normalizeFoodName(alias);
    if (key === "" || seen.has(key)) continue;
    seen.add(key);
    out.push(alias);
  }
  return out;
}

function text(input: unknown): string | null {
  if (input === null || input === undefined) return null;
  const value = String(input).trim();
  return value === "" ? null : value;
}

// ---------------------------------------------------------------------------
// Rows
// ---------------------------------------------------------------------------

type RawRow = { row: number; values: Partial<Record<FieldKey, unknown>> };

type ColumnPlan = {
  units: Partial<Record<NutrientKey, HeaderUnit | null>>;
};

// Value normalization for one row. Returns the object handed to foodItemSchema
// plus any problems found before validation.
export function normalizeFoodRow(
  raw: RawRow,
  plan: ColumnPlan,
  options: FoodImportOptions,
): { values: Record<string, unknown>; errors: ImportIssue[]; warnings: ImportIssue[] } {
  const { row, values } = raw;
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const name = text(values.name) ?? "";
  const out: Record<string, unknown> = {
    name,
    brand: text(values.brand),
    cuisine: text(values.cuisine),
    servingLabel: text(values.servingLabel),
    source: text(values.source) ?? options.defaultSource ?? null,
    sourceRef: text(values.sourceRef) ?? text(values.externalId),
    aliases: mergeAliases(name, parseAliases(values.aliases), parseAliases(values.localName)),
  };

  const diet = parseDiet(values.diet);
  if (diet === "invalid") {
    warnings.push({ row, field: "diet", message: `Unknown diet "${text(values.diet)}" was left blank.` });
  }
  out.diet = diet === "invalid" ? null : diet;

  const categoryKey = String(values.category ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  if (NAME_INFERRED_CATEGORIES.has(categoryKey)) {
    out.category = inferCategory(name, (out.diet as FoodDiet | null) ?? null, categoryKey);
  } else {
    const { category, known } = mapCategory(values.category);
    out.category = category;
    if (!known) {
      warnings.push({ row, field: "category", message: `Unknown category "${text(values.category)}" was saved as Other.` });
    }
  }

  const servings = parseServings(values.servings);
  for (const message of servings.problems) errors.push({ row, field: "servings", message });
  out.servings = servings.servings;

  // Base unit: explicit column, else the serving size's unit, else grams.
  const baseUnit = parseBaseUnit(values.baseUnit);
  if (baseUnit === "invalid") {
    errors.push({ row, field: "base_unit", message: `Base unit "${text(values.baseUnit)}" must be g or ml.` });
  }
  const serving = parseServingSize(values.servingSize);
  if (serving === "invalid") {
    errors.push({ row, field: "serving_size", message: `Serving size "${text(values.servingSize)}" isn't a number of g or ml.` });
  }
  const servingValue = serving && serving !== "invalid" ? serving : null;
  const resolvedBase: FoodBaseUnit =
    baseUnit && baseUnit !== "invalid" ? baseUnit : (servingValue?.unit ?? "g");
  if (servingValue?.unit && baseUnit && baseUnit !== "invalid" && servingValue.unit !== baseUnit) {
    errors.push({
      row,
      field: "serving_size",
      message: `Serving size is in ${servingValue.unit} but the base unit is ${baseUnit}.`,
    });
  }
  out.baseUnit = resolvedBase;
  out.servingSizeG = servingValue ? servingValue.value : null;
  // Without a serving_size column, the first named serving is the piece size.
  const firstServing = servings.servings?.[0];
  if (firstServing && out.servingSizeG === null) {
    out.servingSizeG = firstServing.amountG;
    out.servingLabel ??= pieceLabel(firstServing.label);
  }

  const provided: NutrientKey[] = [];
  out.providedNutrients = provided;
  for (const key of NUTRIENT_KEYS) {
    const info = NUTRIENTS[key];
    const field = info.importKey;
    const parsed = parseNumberValue(values[key]);
    if (parsed.kind === "empty") {
      out[key] = undefined;
      continue;
    }
    provided.push(key);
    if (parsed.kind === "invalid") {
      errors.push({ row, field, message: `${info.label} "${parsed.text}" isn't a number.` });
      continue;
    }
    if (parsed.volume) {
      errors.push({ row, field, message: `${info.label} can't be a volume.` });
      continue;
    }
    // Value unit (e.g. "12 mg") beats the column unit, which beats the hint.
    const unit = parsed.unit ?? plan.units[key] ?? (info.micro ? options.sourceUnitHints?.[key] : undefined) ?? info.unit;
    if (info.unit === "kcal") {
      if (unit === "kj") {
        errors.push({ row, field, message: "Calories must be in kcal, not kJ." });
        continue;
      }
      if (unit !== "kcal") {
        errors.push({ row, field, message: `Calories must be in kcal, not ${unit}.` });
        continue;
      }
      out[key] = parsed.value;
      continue;
    }
    if (unit === "kcal" || unit === "kj") {
      errors.push({ row, field, message: `${info.label} must be a weight (g, mg or mcg).` });
      continue;
    }
    out[key] = convertMass(parsed.value, unit, info.unit as MassUnit);
  }

  return { values: out, errors, warnings };
}

// Builds the stored row from validated foodItemSchema values. Also used by the
// custom-food form, so both derive nameNormalized and searchText the same way.
export function toNormalizedFoodRow(
  row: number,
  values: ReturnType<typeof foodItemSchema.parse>,
  isVerified: boolean,
): NormalizedFoodRow {
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, values[key] as number])) as Nutrients;
  return {
    row,
    name: values.name,
    nameNormalized: normalizeFoodName(values.name),
    brand: values.brand,
    category: values.category,
    cuisine: values.cuisine,
    baseUnit: values.baseUnit,
    servingLabel: values.servingLabel,
    servingSizeG: values.servingSizeG as number | null,
    ...nutrients,
    source: values.source,
    sourceRef: values.sourceRef,
    isVerified,
    aliases: values.aliases,
    diet: values.diet,
    servings: values.servings,
    providedNutrients: values.providedNutrients,
    searchText: buildFoodSearchText(values.name, values.brand, [...values.aliases, values.cuisine]),
  };
}

// Field key in foodItemSchema → the import column shown in errors.
function issueField(path: PropertyKey | undefined): string | undefined {
  if (path === undefined) return undefined;
  const key = String(path);
  if (key === "servingSizeG") return "serving_size";
  if (key === "providedNutrients") return undefined;
  return FIELD_IMPORT_KEYS[key as FieldKey] ?? key;
}

export function validateFoodRow(
  raw: RawRow,
  plan: ColumnPlan,
  options: FoodImportOptions,
): { row: NormalizedFoodRow | null; errors: ImportIssue[]; warnings: ImportIssue[] } {
  const normalized = normalizeFoodRow(raw, plan, options);
  const parsed = foodItemSchema.safeParse(normalized.values);
  const errors = [...normalized.errors];
  if (!parsed.success) {
    const seen = new Set(errors.map((error) => error.field));
    for (const issue of parsed.error.issues) {
      const field = issueField(issue.path[0]);
      if (seen.has(field)) continue;
      seen.add(field);
      errors.push({ row: raw.row, field, message: issue.message });
    }
  }
  if (errors.length > 0 || !parsed.success) return { row: null, errors, warnings: normalized.warnings };

  const warnings = [...normalized.warnings];
  if (hasAllZeroNutrients(parsed.data as unknown as Partial<Nutrients>)) {
    warnings.push({ row: raw.row, message: "Every nutrient is 0. Check the values." });
  }
  return { row: toNormalizedFoodRow(raw.row, parsed.data, parseBoolean(raw.values.isVerified)), errors: [], warnings };
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

export function detectFoodImportFormat(fileName: string | null | undefined, input: string): FoodImportFormat {
  const extension = fileName?.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1];
  if (extension === "json") return "json";
  if (extension === "csv" || extension === "tsv" || extension === "txt") return "csv";
  const first = input.replace(/^﻿/, "").trimStart()[0];
  return first === "[" || first === "{" ? "json" : "csv";
}

function byteLength(input: string): number {
  return new TextEncoder().encode(input).length;
}

function formatBytes(bytes: number): string {
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}

function emptyResult(errors: ImportIssue[], totalRows = 0): FoodImportResult {
  return {
    rows: [],
    errors,
    warnings: [],
    summary: {
      totalRows,
      validRows: 0,
      errorRows: totalRows,
      duplicateRows: 0,
      warningRows: 0,
      columns: [],
      unknownColumns: [],
      unitlessColumns: [],
    },
  };
}

type Table = { headers: string[]; rows: { row: number; cells: Record<string, unknown> }[] } | { error: string };

function readCsvTable(input: string): Table {
  const parsed = parseCsv(input);
  if (parsed.error) return { error: parsed.error.message };
  const [header, ...records] = parsed.records;
  if (!header) return { error: "The file is empty." };
  const headers = header.fields.map((value) => value.trim());
  const rows: { row: number; cells: Record<string, unknown> }[] = [];
  for (const record of records) {
    const cells: Record<string, unknown> = {};
    headers.forEach((name, index) => {
      cells[`${index}`] = record.fields[index] ?? "";
    });
    const extra = record.fields.slice(headers.length).filter((value) => value.trim() !== "");
    if (extra.length > 0) cells.__extra = record.fields.length;
    rows.push({ row: record.line, cells });
  }
  return { headers, rows };
}

function readJsonTable(input: string): Table {
  let data: unknown;
  try {
    data = JSON.parse(input.replace(/^﻿/, ""));
  } catch (error) {
    return { error: `The file isn't valid JSON: ${(error as Error).message}` };
  }
  const items =
    Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { foods?: unknown }).foods)
      ? (data as { foods: unknown[] }).foods
      : null;
  if (!items) return { error: 'JSON must be an array of foods or an object like { "foods": [...] }.' };

  // Column index per distinct key, in first-seen order.
  const headers: string[] = [];
  const indexOf = new Map<string, number>();
  const rows: { row: number; cells: Record<string, unknown> }[] = [];
  items.forEach((item, i) => {
    const cells: Record<string, unknown> = {};
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      cells.__notObject = true;
    } else {
      for (const [key, value] of Object.entries(item)) {
        let index = indexOf.get(key);
        if (index === undefined) {
          index = headers.length;
          headers.push(key);
          indexOf.set(key, index);
        }
        cells[`${index}`] = value;
      }
    }
    rows.push({ row: i + 1, cells });
  });
  return { headers, rows };
}

export function parseFoodImport(
  input: string,
  format: FoodImportFormat,
  options: FoodImportOptions = {},
): FoodImportResult {
  const maxBytes = options.maxBytes ?? FOOD.importMaxBytesScript;
  const maxRows = options.maxRows ?? FOOD.importMaxRows;

  const bytes = byteLength(input);
  if (bytes > maxBytes) {
    return emptyResult([
      { row: 0, message: `The file is ${formatBytes(bytes)}; the limit is ${formatBytes(maxBytes)}. Split it into smaller files.` },
    ]);
  }

  const table = format === "json" ? readJsonTable(input) : readCsvTable(input);
  if ("error" in table) return emptyResult([{ row: 0, message: table.error }]);
  if (table.rows.length > maxRows) {
    return emptyResult(
      [
        {
          row: 0,
          message: `The file has ${table.rows.length.toLocaleString("en-US")} rows; the limit is ${maxRows.toLocaleString("en-US")}. Split it into smaller files.`,
        },
      ],
      table.rows.length,
    );
  }
  if (table.rows.length === 0) return emptyResult([{ row: 0, message: "The file has no food rows." }]);

  // Map every column once.
  const fileErrors: ImportIssue[] = [];
  // Column index → field and the unit its header names.
  const columns = new Map<number, { field: FieldKey; unit: HeaderUnit | null; raw: string }>();
  const fieldColumn = new Map<FieldKey, string>();
  const unitless = new Set<NutrientKey>();
  const unknownColumns: string[] = [];
  table.headers.forEach((raw, index) => {
    if (raw.trim() === "") return;
    const header = normalizeHeader(raw);
    if (header.kind === "kilojoules") {
      fileErrors.push({
        row: 0,
        field: raw,
        message: `Column "${raw}" is in kilojoules. Convert it to kcal (kJ ÷ 4.184) and name the column "calories".`,
      });
      return;
    }
    if (header.kind === "unknown") {
      unknownColumns.push(raw);
      return;
    }
    const previous = fieldColumn.get(header.field);
    // JSON objects may name a field differently from one another ("kcal" in
    // one, "energy_kcal" in the next), so there a clash only matters when
    // one object has both; CSV columns apply to every row.
    if (previous !== undefined && format === "csv") {
      fileErrors.push({
        row: 0,
        field: raw,
        message: `Columns "${previous}" and "${raw}" both mean "${header.importKey}". Keep one.`,
      });
      return;
    }
    if (previous === undefined) fieldColumn.set(header.field, raw);
    columns.set(index, { field: header.field, unit: header.unit, raw });
    if (NUTRIENTS[header.field as NutrientKey]?.micro && !header.unit) unitless.add(header.field as NutrientKey);
  });
  if (!fieldColumn.has("name")) {
    fileErrors.push({ row: 0, field: "name", message: 'No name column found (expected "name", "food", "item" or "dish").' });
  }
  if (!fieldColumn.has("calories")) {
    fileErrors.push({ row: 0, field: "calories", message: 'No calories column found (expected "calories", "kcal" or "energy_kcal").' });
  }
  if (fileErrors.length > 0) return emptyResult(fileErrors, table.rows.length);

  const unitlessColumns = NUTRIENT_KEYS.filter((key) => unitless.has(key));

  // Rows.
  const errors: ImportIssue[] = [];
  const warnings: ImportIssue[] = [];
  const errorRowSet = new Set<number>();
  const byKey = new Map<string, NormalizedFoodRow>();
  let duplicateRows = 0;

  for (const { row, cells } of table.rows) {
    if (cells.__notObject) {
      errors.push({ row, message: "Each item must be an object." });
      errorRowSet.add(row);
      continue;
    }
    if (typeof cells.__extra === "number") {
      errors.push({
        row,
        message: `This row has ${cells.__extra} values but the header has ${table.headers.length} columns. Quote values that contain the delimiter.`,
      });
      errorRowSet.add(row);
      continue;
    }
    const values: Partial<Record<FieldKey, unknown>> = {};
    const plan: ColumnPlan = { units: {} };
    const source = new Map<FieldKey, string>();
    let clash: ImportIssue | null = null;
    for (const [index, column] of columns) {
      const cell = cells[`${index}`];
      if (cell === undefined) continue;
      const earlier = source.get(column.field);
      if (earlier !== undefined) {
        clash ??= { row, field: column.raw, message: `"${earlier}" and "${column.raw}" both give ${FIELD_IMPORT_KEYS[column.field]}. Keep one.` };
        continue;
      }
      source.set(column.field, column.raw);
      values[column.field] = cell;
      if (column.field in NUTRIENTS) plan.units[column.field as NutrientKey] = column.unit;
    }
    if (clash) {
      errors.push(clash);
      errorRowSet.add(row);
      continue;
    }

    const result = validateFoodRow({ row, values }, plan, options);
    warnings.push(...result.warnings);
    if (!result.row) {
      errors.push(...result.errors);
      errorRowSet.add(row);
      continue;
    }
    const key = `${result.row.nameNormalized}\u0000${result.row.brand ?? ""}`;
    const earlier = byKey.get(key);
    if (earlier) {
      duplicateRows++;
      warnings.push({
        row: earlier.row,
        field: "name",
        message: `Same name and brand as row ${row}; row ${row} is imported instead.`,
      });
      byKey.delete(key);
    }
    byKey.set(key, result.row);
  }

  const rows = [...byKey.values()].sort((a, b) => a.row - b.row);
  return {
    rows,
    errors,
    warnings,
    summary: {
      totalRows: table.rows.length,
      validRows: rows.length,
      errorRows: errorRowSet.size,
      duplicateRows,
      warningRows: new Set(warnings.map((warning) => warning.row)).size,
      columns: [...fieldColumn.keys()].map((field) => FIELD_IMPORT_KEYS[field]),
      unknownColumns,
      unitlessColumns,
    },
  };
}

// Parses "vitamin_a=mcg,sodium=g" (CLI) into unit hints.
export function parseSourceUnitHints(input: string | null | undefined): SourceUnitHints | { error: string } {
  const hints: SourceUnitHints = {};
  if (!input) return hints;
  for (const part of input.split(",")) {
    const [rawKey, rawUnit] = part.split("=").map((value) => value?.trim().toLowerCase());
    const header = rawKey ? normalizeHeader(rawKey) : null;
    const unit = rawUnit === "ug" || rawUnit === "µg" ? "mcg" : rawUnit;
    if (!header || header.kind !== "field" || !(NUTRIENT_KEYS as readonly string[]).includes(header.field)) {
      return { error: `Unknown nutrient "${rawKey}" in --units.` };
    }
    if (!(MASS_UNIT_VALUES as readonly string[]).includes(unit ?? "")) {
      return { error: `Unit for ${rawKey} must be g, mg or mcg.` };
    }
    hints[header.field as NutrientKey] = unit as MassUnit;
  }
  return hints;
}
