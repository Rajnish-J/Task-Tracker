import { calculateAge, calculateMacroTargets, scaleNutrients, type HealthTargetKey, type ScalableFood } from "./calculations";
import {
  HEALTH_LIMITS,
  HEALTH_PROFILE_DEFAULTS,
  MEAL_TYPE_ORDER,
  MEAL_TYPE_VALUES,
  MICRO_NUTRIENTS,
  microAgeBand,
  type FoodEntryUnit,
  type MealType,
  type MicroNutrientInfo,
  type MicroNutrientKey,
  type Sex,
} from "./constants";
import { addDaysIso, eachDayIso } from "./dates";
import type { FoodSearchResult } from "./food-ranking";
import { NUTRIENT_KEYS, pickNutrients, zeroNutrients, type NutrientKey, type Nutrients } from "./nutrients";

// Pure nutrition rules for spec 5: the server-side entry snapshot, targets
// for every nutrition page, percent-of-calories math, micronutrient coverage
// and the duplicate-submit guard. No database or React imports, so the server
// actions, the pages and the unit tests share one implementation.

const NUTRITION = HEALTH_LIMITS.nutrition;

// ---------------------------------------------------------------------------
// Entry snapshots (HT-NUTRI-02, HT-NUTRI-07)
// ---------------------------------------------------------------------------

// A food as loaded from the catalog: every nutrient per 100 base units.
export type CatalogFood = ScalableFood & Nutrients;

export type EntrySnapshot = Nutrients & { quantityInBase: number };

export type SnapshotFailure = {
  ok: false;
  reason: "unit_mismatch" | "no_serving_size" | "quantity_out_of_range" | "implausible";
  message: string;
};

export type SnapshotResult = { ok: true; snapshot: EntrySnapshot; warnings: string[] } | SnapshotFailure;

const MACROS: NutrientKey[] = ["proteinG", "carbsG", "fatG", "fiberG"];

// The nutrients stored on a FoodEntry: the catalog values scaled to the
// logged quantity. Unrounded. The only place a snapshot is computed; the
// request never supplies nutrient values.
//
// After scaling: no negative values, at most 20,000 kcal, and no single macro
// heavier than the food itself. Sugar is clamped to carbs and saturated +
// trans fat to total fat (the catalog allows a 0.5 g rounding slack per
// 100 g, which scaling can magnify); each clamp is returned as a warning.
// Why a scaled snapshot can't be stored, or null when it can: every value
// finite and not negative, at most 20,000 kcal (more is a typo in the
// quantity), and no single macro heavier than the food itself (bad catalog
// data). The 0.5 g epsilon absorbs rounding in the catalog values.
export function nutrientSanityIssue(snapshot: EntrySnapshot): string | null {
  for (const key of NUTRIENT_KEYS) {
    if (!Number.isFinite(snapshot[key]) || snapshot[key] < 0) return "This food has invalid nutrition data.";
  }
  if (snapshot.calories > NUTRITION.maxEntryCalories) return "That quantity is too large.";
  for (const key of MACROS) {
    if (snapshot[key] > snapshot.quantityInBase + HEALTH_LIMITS.food.epsilonG) {
      return "This food has more nutrients than its weight. Check its data.";
    }
  }
  return null;
}

export function computeEntrySnapshot(food: CatalogFood, quantity: number, unit: FoodEntryUnit): SnapshotResult {
  const scaled = scaleNutrients(food, quantity, unit);
  if (!scaled.ok) {
    return {
      ok: false,
      reason: scaled.reason,
      message: scaled.reason === "quantity_out_of_range" && quantity > 0 ? "That quantity is too large." : scaled.message,
    };
  }

  const snapshot: EntrySnapshot = { ...pickNutrients(scaled), quantityInBase: scaled.quantityInBase };
  const warnings: string[] = [];

  const issue = nutrientSanityIssue(snapshot);
  if (issue) return { ok: false, reason: "implausible", message: issue };

  if (snapshot.sugarG > snapshot.carbsG) {
    warnings.push(`sugar ${snapshot.sugarG} g clamped to carbs ${snapshot.carbsG} g`);
    snapshot.sugarG = snapshot.carbsG;
  }
  const fatParts = snapshot.saturatedFatG + snapshot.transFatG;
  if (fatParts > snapshot.fatG) {
    warnings.push(`saturated + trans fat ${fatParts} g clamped to fat ${snapshot.fatG} g`);
    const scale = fatParts > 0 ? snapshot.fatG / fatParts : 0;
    snapshot.saturatedFatG *= scale;
    snapshot.transFatG *= scale;
  }

  return { ok: true, snapshot, warnings };
}

// Rescales an existing snapshot to a new quantity. Used when an entry's food
// has since been deleted from the catalog, so it can't be recomputed.
export function rescaleSnapshot(
  snapshot: EntrySnapshot,
  newQuantityInBase: number,
): EntrySnapshot | SnapshotFailure {
  const { min, max } = HEALTH_LIMITS.food.quantity;
  if (!Number.isFinite(newQuantityInBase) || newQuantityInBase < min || newQuantityInBase > max) {
    return { ok: false, reason: "quantity_out_of_range", message: "That quantity is too large." };
  }
  const factor = snapshot.quantityInBase > 0 ? newQuantityInBase / snapshot.quantityInBase : 0;
  const next = { quantityInBase: newQuantityInBase } as EntrySnapshot;
  for (const key of NUTRIENT_KEYS) next[key] = snapshot[key] * factor;
  if (next.calories > NUTRITION.maxEntryCalories) {
    return { ok: false, reason: "implausible", message: "That quantity is too large." };
  }
  return next;
}

// ---------------------------------------------------------------------------
// Duplicate guard (HT-NUTRI-07)
// ---------------------------------------------------------------------------

export type EntrySignature = { foodItemId: string; quantity: number; unit: FoodEntryUnit };

// Order-independent fingerprint of a meal's rows.
export function mealSignature(entries: readonly EntrySignature[]): string {
  return entries
    .map((entry) => `${entry.foodItemId}|${entry.quantity}|${entry.unit}`)
    .sort()
    .join(";");
}

// True when an existing meal is the same submission made again within the
// duplicate window (a double-clicked Save, a retried request).
export function isDuplicateSubmission(
  existing: { createdAt: Date; entries: readonly EntrySignature[] },
  incoming: readonly EntrySignature[],
  now: Date = new Date(),
): boolean {
  const age = now.getTime() - existing.createdAt.getTime();
  if (age < 0 || age > NUTRITION.duplicateWindowMs) return false;
  return mealSignature(existing.entries) === mealSignature(incoming);
}

// ---------------------------------------------------------------------------
// Targets and percentages (HT-NUTRI-03, HT-NUTRI-04)
// ---------------------------------------------------------------------------

export const NUTRITION_METRIC_KEYS = ["calories", "carbs", "sugar", "protein", "fat", "fiber"] as const;
export type NutritionMetric = (typeof NUTRITION_METRIC_KEYS)[number];

export type NutritionMetricRule = {
  nutrient: NutrientKey;
  unit: "kcal" | "g";
  // target: a goal to reach; limit: a ceiling to stay under.
  kind: "target" | "limit";
  targetKey: HealthTargetKey;
  // Going past the target is worth flagging (calories, carbs, fat, sugar);
  // protein and fiber are simply "reached".
  overIsBad: boolean;
  // kcal per gram for percent-of-calories (4/4/9); null for calories.
  kcalPerG: number | null;
};

const KCAL = NUTRITION.kcalPerGram;

export const NUTRITION_METRIC_RULES: Record<NutritionMetric, NutritionMetricRule> = {
  calories: { nutrient: "calories", unit: "kcal", kind: "target", targetKey: "calorieTarget", overIsBad: true, kcalPerG: null },
  carbs: { nutrient: "carbsG", unit: "g", kind: "target", targetKey: "carbTargetG", overIsBad: true, kcalPerG: KCAL.carbs },
  sugar: { nutrient: "sugarG", unit: "g", kind: "limit", targetKey: "sugarLimitG", overIsBad: true, kcalPerG: KCAL.carbs },
  protein: { nutrient: "proteinG", unit: "g", kind: "target", targetKey: "proteinTargetG", overIsBad: false, kcalPerG: KCAL.protein },
  fat: { nutrient: "fatG", unit: "g", kind: "target", targetKey: "fatTargetG", overIsBad: true, kcalPerG: KCAL.fat },
  fiber: { nutrient: "fiberG", unit: "g", kind: "target", targetKey: "fiberTargetG", overIsBad: false, kcalPerG: KCAL.carbs },
};

export function isNutritionMetric(value: unknown): value is NutritionMetric {
  return typeof value === "string" && (NUTRITION_METRIC_KEYS as readonly string[]).includes(value);
}

// Reference intake used when the profile has no calorie target yet (the
// basis of the FDA Daily Values).
export const REFERENCE_DAILY_KCAL = 2000;

export type ProfileTargets = Partial<Record<HealthTargetKey, number | null>>;

export type DailyTarget = {
  value: number;
  kind: "target" | "limit";
  // profile: the user's own target; default: derived from the calorie target
  // (or the 2,000 kcal reference) with the app's default split.
  source: "profile" | "default";
  // Carbs only: 45–65 % of the calorie basis, in grams.
  band?: [number, number];
};

// The per-day target for a metric. Calories have no fallback: without a
// calorie target the page shows none. Macro fallbacks use the same split as
// spec 3's calculator, so a default never disagrees with a later calculation.
export function nutrientTarget(metric: NutritionMetric, targets: ProfileTargets): DailyTarget | null {
  const rule = NUTRITION_METRIC_RULES[metric];
  const own = targets[rule.targetKey];
  const calorieBasis = targets.calorieTarget ?? REFERENCE_DAILY_KCAL;
  const band: [number, number] | undefined =
    metric === "carbs"
      ? [
          Math.round((calorieBasis * NUTRITION.carbPctRange[0]) / 100 / KCAL.carbs),
          Math.round((calorieBasis * NUTRITION.carbPctRange[1]) / 100 / KCAL.carbs),
        ]
      : undefined;

  if (typeof own === "number" && own > 0) return { value: own, kind: rule.kind, source: "profile", band };
  if (metric === "calories") return null;

  const defaults = calculateMacroTargets(calorieBasis);
  const fallback: Record<Exclude<NutritionMetric, "calories">, number> = {
    carbs: band ? Math.round((band[0] + band[1]) / 2) : defaults.carbTargetG,
    sugar: defaults.sugarLimitG,
    protein: defaults.proteinTargetG,
    fat: defaults.fatTargetG,
    fiber: Math.round((calorieBasis / 1000) * NUTRITION.fiberPer1000Kcal),
  };
  return { value: fallback[metric], kind: rule.kind, source: "default", band };
}

// Share of calories from `grams` of a macro (4/4/9 kcal per gram), or null
// when there were no calories to compare against (shown as "—").
export function pctOfCalories(grams: number, kcalPerG: number, totalKcal: number): number | null {
  if (!(totalKcal > 0)) return null;
  return ((grams * kcalPerG) / totalKcal) * 100;
}

export type TargetProgress = {
  // value / target, uncapped (1 = exactly on target).
  ratio: number;
  // Never negative: fiber and protein past target simply read 0 remaining.
  remaining: number;
  over: number;
  // Past the target where that matters (sugar over its limit, calories over).
  exceeded: boolean;
};

export function targetProgress(value: number, target: number, overIsBad: boolean): TargetProgress {
  const ratio = target > 0 ? value / target : 0;
  const over = Math.max(0, value - target);
  return { ratio, remaining: Math.max(0, target - value), over, exceeded: overIsBad && over > 0 };
}

// A protein hint per kg of body weight (0.8 g/kg is the adult RDA).
export function proteinPerKg(dailyProteinG: number, weightKg: number | null): number | null {
  if (!weightKg || weightKg <= 0) return null;
  return dailyProteinG / weightKg;
}

// ---------------------------------------------------------------------------
// Series helpers
// ---------------------------------------------------------------------------

export type DailyValue = { date: string; value: number };

// Trailing `window`-day average at each day of a continuous (zero-filled)
// series. Days before the series' start count as missing, not zero, so pass
// `window - 1` extra leading days when they're available.
export function trailingAverage(series: readonly DailyValue[], window = 7): DailyValue[] {
  return series.map((point, index) => {
    const start = addDaysIso(point.date, -(window - 1));
    let sum = 0;
    let count = 0;
    for (let i = index; i >= 0 && series[i].date >= start; i--) {
      sum += series[i].value;
      count++;
    }
    return { date: point.date, value: count > 0 ? sum / count : 0 };
  });
}

// ---------------------------------------------------------------------------
// Micronutrients (HT-NUTRI-05)
// ---------------------------------------------------------------------------

export type MicroReference = {
  key: MicroNutrientKey;
  label: string;
  unit: "mg" | "mcg";
  rda: number;
  upperLimit: number | null;
  limitFirst: boolean;
};

export type MicroStatus = "low" | "on_track" | "high";

export const MICRO_STATUS_LABELS: Record<MicroStatus, string> = {
  low: "Low",
  on_track: "On track",
  high: "High",
};

// The 11 references for a sex and age. "other" takes the higher of the male
// and female RDA (and the lower upper limit), so "met" is never claimed early.
export function microReferences(sex: Sex, ageYears: number | null): MicroReference[] {
  const band = microAgeBand(ageYears);
  return MICRO_NUTRIENTS.map((info: MicroNutrientInfo) => {
    const male = info.rda.male[band];
    const female = info.rda.female[band];
    const rda = sex === "male" ? male : sex === "female" ? female : Math.max(male, female);
    return {
      key: info.key,
      label: info.label,
      unit: info.unit,
      rda,
      upperLimit: info.upperLimit ? info.upperLimit[band] : null,
      limitFirst: info.limitFirst ?? false,
    };
  });
}

// References for a stored profile (or the 19–30 default with no profile).
export function microReferencesForProfile(
  profile: { sex: string; dateOfBirth: string | null } | null,
  today: string,
): MicroReference[] {
  const sex = (profile?.sex ?? HEALTH_PROFILE_DEFAULTS.sex) as Sex;
  let age: number | null = null;
  if (profile?.dateOfBirth) {
    try {
      age = calculateAge(profile.dateOfBirth, today);
    } catch {
      age = null;
    }
  }
  return microReferences(sex, age);
}

export function microStatus(dailyAverage: number, reference: MicroReference): MicroStatus {
  if (reference.upperLimit !== null && dailyAverage > reference.upperLimit) return "high";
  return dailyAverage >= reference.rda ? "on_track" : "low";
}

export type MicroRow = MicroReference & {
  total: number;
  dailyAverage: number;
  // dailyAverage / rda × 100, uncapped.
  pct: number;
  status: MicroStatus;
};

export type MicroCoverage = {
  rows: MicroRow[];
  met: number;
  total: number;
  // met / total × 100, whole number.
  pct: number;
};

// Range totals → daily averages against each reference. A nutrient with no
// data is 0 and "Low", never missing. Multi-day ranges compare the daily
// average, so 7 days of 1,000 mg calcium reads as 1,000 mg, not 7,000.
export function microCoverage(
  totals: Partial<Record<MicroNutrientKey, number>>,
  days: number,
  references: readonly MicroReference[],
): MicroCoverage {
  const divisor = Math.max(1, days);
  const rows = references.map((reference) => {
    const total = totals[reference.key] ?? 0;
    const dailyAverage = total / divisor;
    return {
      ...reference,
      total,
      dailyAverage,
      pct: reference.rda > 0 ? (dailyAverage / reference.rda) * 100 : 0,
      status: microStatus(dailyAverage, reference),
    };
  });
  const met = rows.filter((row) => row.status === "on_track").length;
  return { rows, met, total: rows.length, pct: rows.length ? Math.round((met / rows.length) * 100) : 0 };
}

// ---------------------------------------------------------------------------
// Range summaries for the detail pages (HT-NUTRI-03)
// ---------------------------------------------------------------------------

// One logged food with its meal, as the detail pages read it.
export type NutritionEntryRow = Nutrients & {
  id: string;
  mealLogId: string;
  logDate: string;
  mealType: MealType;
  mealNotes: string | null;
  // When the meal was eaten: MealLog.loggedAt, or createdAt for older meals.
  mealLoggedAt: string;
  foodItemId: string | null;
  foodName: string;
  brand: string | null;
  quantity: number;
  unit: FoodEntryUnit;
  quantityInBase: number;
  createdAt: string;
};

export type NutritionMealGroup<T extends NutritionEntryRow = NutritionEntryRow> = {
  id: string;
  mealType: MealType;
  notes: string | null;
  // ISO instant the meal was eaten (see NutritionEntryRow.mealLoggedAt).
  loggedAt: string;
  totals: Nutrients;
  entries: T[];
};

export type NutritionDayGroup<T extends NutritionEntryRow = NutritionEntryRow> = {
  date: string;
  totals: Nutrients;
  meals: NutritionMealGroup<T>[];
};

export type NutritionSummary<T extends NutritionEntryRow = NutritionEntryRow> = {
  totals: Nutrients;
  // Every day from `from` to `to`, zero-filled, oldest first.
  series: (Nutrients & { date: string })[];
  mealTotals: Record<MealType, Nutrients>;
  // Days with entries, newest first; meals in day order, entries oldest first.
  days: NutritionDayGroup<T>[];
  daysLogged: number;
};

function addInto(target: Nutrients, source: Nutrients): void {
  for (const key of NUTRIENT_KEYS) target[key] += source[key];
}

// Totals, the daily series, per-meal totals and the grouped entry list for a
// range, all from the same rows, so the hero, chart and table always agree.
// Rows outside from–to are ignored.
export function summarizeNutrition<T extends NutritionEntryRow>(
  rows: readonly T[],
  from: string,
  to: string,
): NutritionSummary<T> {
  const inRange = rows.filter((row) => row.logDate >= from && row.logDate <= to);
  const totals = zeroNutrients();
  const byDate = new Map<string, Nutrients>();
  const mealTotals = Object.fromEntries(MEAL_TYPE_VALUES.map((type) => [type, zeroNutrients()])) as Record<MealType, Nutrients>;
  const meals = new Map<string, NutritionMealGroup<T> & { date: string }>();

  for (const row of inRange) {
    const nutrients = pickNutrients(row);
    addInto(totals, nutrients);
    addInto(mealTotals[row.mealType], nutrients);
    let day = byDate.get(row.logDate);
    if (!day) byDate.set(row.logDate, (day = zeroNutrients()));
    addInto(day, nutrients);

    let meal = meals.get(row.mealLogId);
    if (!meal) {
      meal = {
        id: row.mealLogId,
        mealType: row.mealType,
        notes: row.mealNotes,
        totals: zeroNutrients(),
        entries: [],
        date: row.logDate,
        loggedAt: row.mealLoggedAt,
      };
      meals.set(row.mealLogId, meal);
    }
    addInto(meal.totals, nutrients);
    meal.entries.push(row);
  }

  const mealRank = (type: MealType) => MEAL_TYPE_ORDER.indexOf(type);
  const groups = new Map<string, NutritionMealGroup<T>[]>();
  for (const { date, ...meal } of meals.values()) {
    meal.entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    const list = groups.get(date) ?? [];
    list.push(meal);
    groups.set(date, list);
  }
  const days = [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, list]) => ({
      date,
      totals: byDate.get(date) ?? zeroNutrients(),
      meals: list
        .sort((a, b) => mealRank(a.mealType) - mealRank(b.mealType) || a.loggedAt.localeCompare(b.loggedAt))
        .map((meal) => ({
          id: meal.id,
          mealType: meal.mealType,
          notes: meal.notes,
          loggedAt: meal.loggedAt,
          totals: meal.totals,
          entries: meal.entries,
        })),
    }));

  return {
    totals,
    series: eachDayIso(from, to).map((date) => ({ date, ...(byDate.get(date) ?? zeroNutrients()) })),
    mealTotals,
    days,
    daysLogged: byDate.size,
  };
}

// Daily values of one nutrient, zero-filled from `from` to `to`.
export function dailySeries(rows: readonly NutritionEntryRow[], nutrient: NutrientKey, from: string, to: string): DailyValue[] {
  const byDate = new Map<string, number>();
  for (const row of rows) {
    if (row.logDate < from || row.logDate > to) continue;
    byDate.set(row.logDate, (byDate.get(row.logDate) ?? 0) + row[nutrient]);
  }
  return eachDayIso(from, to).map((date) => ({ date, value: byDate.get(date) ?? 0 }));
}

export type Contributor = { foodName: string; brand: string | null; value: number; share: number; entries: number };

// The foods that contributed most of a nutrient: entries summed per food
// (name + brand), largest first. `share` is of the range total.
export function topContributors(
  rows: readonly NutritionEntryRow[],
  nutrient: NutrientKey,
  limit = 5,
): Contributor[] {
  const total = rows.reduce((sum, row) => sum + row[nutrient], 0);
  const byFood = new Map<string, Contributor>();
  for (const row of rows) {
    if (row[nutrient] <= 0) continue;
    const key = `${row.foodName.toLowerCase()}\u0000${(row.brand ?? "").toLowerCase()}`;
    const current = byFood.get(key) ?? { foodName: row.foodName, brand: row.brand, value: 0, share: 0, entries: 0 };
    current.value += row[nutrient];
    current.entries += 1;
    byFood.set(key, current);
  }
  return [...byFood.values()]
    .map((item) => ({ ...item, share: total > 0 ? item.value / total : 0 }))
    .sort((a, b) => b.value - a.value || a.foodName.localeCompare(b.foodName))
    .slice(0, limit);
}

// ---------------------------------------------------------------------------
// Editing entries whose food left the catalog
// ---------------------------------------------------------------------------

// A stand-in "food" rebuilt from an entry's snapshot (per 100 base units), so
// the quantity input can preview a new amount. Only the entry's own unit
// works: there is no catalog row to convert with.
export function snapshotFood(entry: {
  id: string;
  foodName: string;
  brand: string | null;
  quantity: number;
  unit: FoodEntryUnit;
  snapshot: Nutrients & { quantityInBase: number };
}): {
  food: {
    id: string;
    name: string;
    brand: string | null;
    category: "other";
    baseUnit: "g" | "ml";
    servingLabel: string | null;
    servingSizeG: number | null;
    calories: number;
    proteinG: number;
    carbsG: number;
    sugarG: number;
    fatG: number;
    fiberG: number;
    isCustom: false;
  };
  units: FoodEntryUnit[];
} {
  const { snapshot } = entry;
  const per100 = (value: number) => (snapshot.quantityInBase > 0 ? (value * 100) / snapshot.quantityInBase : 0);
  const piece = entry.unit === "piece";
  return {
    food: {
      id: `removed:${entry.id}`,
      name: entry.foodName,
      brand: entry.brand,
      category: "other",
      baseUnit: piece ? "g" : entry.unit === "ml" ? "ml" : "g",
      servingLabel: piece ? "1 piece" : null,
      servingSizeG: piece && entry.quantity > 0 ? snapshot.quantityInBase / entry.quantity : null,
      calories: per100(snapshot.calories),
      proteinG: per100(snapshot.proteinG),
      carbsG: per100(snapshot.carbsG),
      sugarG: per100(snapshot.sugarG),
      fatG: per100(snapshot.fatG),
      fiberG: per100(snapshot.fiberG),
      isCustom: false,
    },
    units: [entry.unit],
  };
}

// One meal with its entries, for the composer's edit mode. `food` is the
// catalog row (search-result shape), or null once it has left the catalog.
export type MealForEdit = {
  id: string;
  logDate: string;
  // ISO instant the meal was eaten (loggedAt, or createdAt for older meals).
  loggedAt: string;
  mealType: MealType;
  notes: string | null;
  entries: {
    entryId: string;
    quantity: number;
    unit: FoodEntryUnit;
    foodName: string;
    brand: string | null;
    food: FoodSearchResult | null;
    snapshot: Nutrients & { quantityInBase: number };
  }[];
};
