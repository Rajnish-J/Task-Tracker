import { cache } from "react";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import { getHealthUserId } from "@/lib/health/session";
import { db } from "@/lib/db";
import {
  compareActivityEntriesDesc,
  isWorkout,
  toActivityEntryRow,
  type ActivityEntryRow,
} from "@/lib/health/activity";
import { resolveBurnWeight, type BurnWeight } from "@/lib/health/calculations";
import {
  activityLogs,
  bodyMetrics,
  foodEntries,
  foodImportBatches,
  foodItems,
  healthProfiles,
  mealLogs,
  waterLogs,
  type BodyMetric,
  type FoodEntry,
  type FoodImportBatch,
  type HealthProfile,
  type MealLog,
} from "@/lib/db/schema";
import type { FoodBaseUnit, FoodCategory, FoodDiet, FoodEntryUnit, FoodServing, HealthRange, MealType } from "@/lib/health/constants";
import {
  buildDashboardData,
  dashboardLoadFrom,
  type DashboardFoodDay,
  type HealthDashboardData,
} from "@/lib/health/dashboard";
import { escapeLike, normalizeSearchQuery, type FoodSearchResult } from "@/lib/health/food-ranking";
import { foodResultColumns, toFoodResult } from "@/lib/health/food-search";
import { eachDayIso } from "@/lib/health/dates";
import { HEALTH_METRICS, type HealthMetricKey } from "@/lib/health/metrics";
import { NUTRIENT_KEYS, pickNutrients, providedNutrientKeys, type NutrientKey, type Nutrients } from "@/lib/health/nutrients";
import {
  summarizeNutrition,
  type MealForEdit,
  type NutritionEntryRow,
  type NutritionSummary,
} from "@/lib/health/nutrition";
import type { DailyTotals, WeightPoint } from "@/lib/health/progress";
import { resolveHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";
import type { WaterEntryRow } from "@/lib/health/water";
import { openMetric, openNotes, openProfile, ACTIVITY, MEAL, METRIC } from "@/lib/health/sealing";
import { userCipher } from "@/lib/security/cipher";

// Read helpers for the health module. Every function derives the user from the
// session (redirecting to /login without one), so data is always owner-scoped.

// The signed-in user's profile, or null before onboarding has created one.
// Wrapped in cache() so the health layout and a page can both call it in the
// same request without a second query.
export async function getHealthProfileForUser(userId: string): Promise<HealthProfile | null> {
  const profile = await db.query.healthProfiles.findFirst({
    where: eq(healthProfiles.userId, userId),
  });
  return profile ? openProfile(await userCipher(userId), profile) : null;
}

export const getHealthProfile = cache(async (): Promise<HealthProfile | null> => getHealthProfileForUser(await getHealthUserId()));

// The most recent weigh-in by date, or null.
export async function getLatestBodyMetricForUser(userId: string): Promise<BodyMetric | null> {
  const [row] = await db
    .select()
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(desc(bodyMetrics.logDate))
    .limit(1);
  return row ? openMetric(await userCipher(userId), row) : null;
}

export const getLatestBodyMetric = cache(async (): Promise<BodyMetric | null> => getLatestBodyMetricForUser(await getHealthUserId()));

// Weigh-ins dated from–to (inclusive, oldest first) plus the last one before
// `from`, which the weight page uses as the range's starting point.
export async function getBodyMetricsInRangeForUser(userId: string, from: string, to: string): Promise<{ metrics: BodyMetric[]; before: BodyMetric | null }> {
    const [metrics, [before]] = await Promise.all([
      db
        .select()
        .from(bodyMetrics)
        .where(and(eq(bodyMetrics.userId, userId), gte(bodyMetrics.logDate, from), lte(bodyMetrics.logDate, to)))
        .orderBy(asc(bodyMetrics.logDate)),
      db
        .select()
        .from(bodyMetrics)
        .where(and(eq(bodyMetrics.userId, userId), lt(bodyMetrics.logDate, from)))
        .orderBy(desc(bodyMetrics.logDate))
        .limit(1),
    ]);
    const cipher = await userCipher(userId);
    return {
      metrics: metrics.map((row) => openMetric(cipher, row)),
      before: before ? openMetric(cipher, before) : null,
    };
  }

export const getBodyMetricsInRange = cache(async (from: string, to: string): Promise<{ metrics: BodyMetric[]; before: BodyMetric | null }> => getBodyMetricsInRangeForUser(await getHealthUserId(), from, to));

// Every weigh-in as (date, kg), oldest first. One row per day, so even years
// of history stay small; goal progress needs the very first weigh-in.
export async function getWeightHistoryForUser(userId: string): Promise<WeightPoint[]> {
  const rows = await db
    .select({ date: bodyMetrics.logDate, weightKg: bodyMetrics.weightKg, weightKgEnc: bodyMetrics.weightKgEnc })
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(asc(bodyMetrics.logDate));
  const cipher = await userCipher(userId);
  return rows.map((row) => ({
    date: row.date,
    weightKg: cipher.openNumber(METRIC, "weightKg", row.weightKgEnc, row.weightKg) ?? row.weightKg,
  }));
}

export const getWeightHistory = cache(async (): Promise<WeightPoint[]> => getWeightHistoryForUser(await getHealthUserId()));

// Calories eaten, steps walked, calories burned (estimated) and water drunk
// per day from–to (inclusive), with a zero row for every day that has no data.
export async function getDailyInsightTotalsForUser(userId: string, from: string, to: string): Promise<DailyTotals[]> {
  const [calorieRows, stepRows, waterRows] = await Promise.all([
    db
      .select({ date: mealLogs.logDate, total: sql<number>`coalesce(sum(${foodEntries.calories}), 0)`.mapWith(Number) })
      .from(foodEntries)
      .innerJoin(mealLogs, eq(foodEntries.mealLogId, mealLogs.id))
      .where(and(eq(mealLogs.userId, userId), gte(mealLogs.logDate, from), lte(mealLogs.logDate, to)))
      .groupBy(mealLogs.logDate),
    db
      .select({
        date: activityLogs.logDate,
        total: sql<number>`coalesce(sum(${activityLogs.steps}), 0)`.mapWith(Number),
        burned: sql<number>`coalesce(sum(${activityLogs.caloriesBurned}), 0)`.mapWith(Number),
      })
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, userId), gte(activityLogs.logDate, from), lte(activityLogs.logDate, to)))
      .groupBy(activityLogs.logDate),
    db
      .select({ date: waterLogs.logDate, total: sql<number>`coalesce(sum(${waterLogs.amountMl}), 0)`.mapWith(Number) })
      .from(waterLogs)
      .where(and(eq(waterLogs.userId, userId), gte(waterLogs.logDate, from), lte(waterLogs.logDate, to)))
      .groupBy(waterLogs.logDate),
  ]);

  const toMap = (rows: { date: string; total: number }[]) => new Map(rows.map((row) => [row.date, row.total]));
  const calories = toMap(calorieRows);
  const steps = toMap(stepRows);
  const burned = new Map(stepRows.map((row) => [row.date, row.burned]));
  const water = toMap(waterRows);

  return eachDayIso(from, to).map((date) => ({
    date,
    calories: calories.get(date) ?? 0,
    steps: steps.get(date) ?? 0,
    burned: burned.get(date) ?? 0,
    waterMl: water.get(date) ?? 0,
  }));
}

export const getDailyInsightTotals = cache(async (from: string, to: string): Promise<DailyTotals[]> => getDailyInsightTotalsForUser(await getHealthUserId(), from, to));

// ---------------------------------------------------------------------------
// Food catalog (spec 4)
// ---------------------------------------------------------------------------

// Foods the user can search: the shared catalog and their own custom foods.
export async function getFoodCatalogSummaryForUser(userId: string): Promise<{ globalFoods: number; customFoods: number }> {
  const [globalFoods, customFoods] = await Promise.all([
    db.$count(foodItems, isNull(foodItems.ownerUserId)),
    db.$count(foodItems, eq(foodItems.ownerUserId, userId)),
  ]);
  return { globalFoods, customFoods };
}

export const getFoodCatalogSummary = cache(async (): Promise<{ globalFoods: number; customFoods: number }> => getFoodCatalogSummaryForUser(await getHealthUserId()));

// The user's own import runs, newest first.
export async function getRecentFoodImportBatchesForUser(userId: string, limit = 10): Promise<FoodImportBatch[]> {
  return db
    .select()
    .from(foodImportBatches)
    .where(eq(foodImportBatches.userId, userId))
    .orderBy(desc(foodImportBatches.createdAt))
    .limit(limit);
}

export const getRecentFoodImportBatches = cache(async (limit = 10): Promise<FoodImportBatch[]> => getRecentFoodImportBatchesForUser(await getHealthUserId(), limit));

// The foods the user logged most recently (one row per food, with the
// quantity last logged), for the food combobox's empty state and the
// composer's prefill (spec 9 HT-ADD-04). Only this user's entries are read.
export async function getRecentFoodsForUser(userId: string, limit = 5): Promise<FoodSearchResult[]> {
  // The latest entry of each food; DISTINCT ON keeps that entry's quantity.
  const recent = db
    .selectDistinctOn([foodEntries.foodItemId], {
      foodItemId: foodEntries.foodItemId,
      quantity: foodEntries.quantity,
      unit: foodEntries.unit,
      lastAt: foodEntries.createdAt,
    })
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), isNotNull(foodEntries.foodItemId)))
    .orderBy(foodEntries.foodItemId, desc(foodEntries.createdAt))
    .as("recent");

  const rows = await db
    .select({
      ...foodResultColumns,
      lastQuantity: recent.quantity,
      lastUnit: recent.unit,
    })
    .from(recent)
    .innerJoin(foodItems, eq(foodItems.id, recent.foodItemId))
    // A food that was since made private to someone else must not leak.
    .where(or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId)))
    .orderBy(desc(recent.lastAt))
    .limit(limit);

  return rows.map(({ lastQuantity, lastUnit, ...row }) => ({
    ...toFoodResult(row),
    lastUsed: { quantity: lastQuantity, unit: lastUnit as FoodEntryUnit },
  }));
}

export const getRecentFoods = cache(async (limit = 5): Promise<FoodSearchResult[]> => getRecentFoodsForUser(await getHealthUserId(), limit));

// One page of the foods the user can see, for the "All foods" browser:
// filtered by a search term (substring of searchText, so names, brands and
// aliases all match), a category and an owner scope, and ordered by name.
export type FoodCatalogScope = "all" | "catalog" | "custom";

export type FoodCatalogPage = {
  rows: FoodSearchResult[];
  total: number;
  page: number;
  pageCount: number;
  pageSize: number;
};

export async function getFoodCatalogPageForUser(userId: string, filters: {
    query: string | null;
    category: FoodCategory | null;
    diet?: FoodDiet | null;
    scope: FoodCatalogScope;
    page: number;
    pageSize: number;
  }): Promise<FoodCatalogPage> {
    const visible =
      filters.scope === "catalog"
        ? isNull(foodItems.ownerUserId)
        : filters.scope === "custom"
          ? eq(foodItems.ownerUserId, userId)
          : or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId));
    const query = normalizeSearchQuery(filters.query);
    const where = and(
      visible,
      filters.category ? eq(foodItems.category, filters.category) : undefined,
      filters.diet ? eq(foodItems.diet, filters.diet) : undefined,
      query ? sql`${foodItems.searchText} ilike ${`%${escapeLike(query)}%`} escape '\\'` : undefined,
    );

    const total = await db.$count(foodItems, where);
    const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(Math.max(1, filters.page), pageCount);

    const rows = await db
      .select(foodResultColumns)
      .from(foodItems)
      .where(where)
      .orderBy(asc(foodItems.nameNormalized), asc(foodItems.brand), asc(foodItems.id))
      .limit(filters.pageSize)
      .offset((page - 1) * filters.pageSize);

    return {
      rows: rows.map(toFoodResult),
      total,
      page,
      pageCount,
      pageSize: filters.pageSize,
    };
  }

export const getFoodCatalogPage = cache(async (filters: {
    query: string | null;
    category: FoodCategory | null;
    diet?: FoodDiet | null;
    scope: FoodCatalogScope;
    page: number;
    pageSize: number;
  }): Promise<FoodCatalogPage> => getFoodCatalogPageForUser(await getHealthUserId(), filters));

// Everything the food detail dialog shows: every nutrient per 100 g/ml plus
// where the values came from. Null when the id is unknown or belongs to
// another user's custom food.
export type FoodDetail = {
  id: string;
  name: string;
  brand: string | null;
  category: FoodCategory;
  cuisine: string;
  baseUnit: FoodBaseUnit;
  servingLabel: string | null;
  servingSizeG: number | null;
  source: string | null;
  sourceRef: string | null;
  isVerified: boolean;
  isCustom: boolean;
  aliases: string[];
  diet: FoodDiet | null;
  servings: FoodServing[];
  // Nutrients with real data, in NUTRIENT_KEYS order. The rest are hidden.
  providedNutrients: NutrientKey[];
  // When someone last corrected the values in the app (ISO), or null.
  editedAt: string | null;
  nutrients: Nutrients;
};

export async function getFoodDetailForUser(userId: string, foodItemId: string): Promise<FoodDetail | null> {
  if (!foodItemId || foodItemId.length > 64) return null;
  const [food] = await db
    .select()
    .from(foodItems)
    .where(
      and(eq(foodItems.id, foodItemId), or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId))),
    )
    .limit(1);
  if (!food) return null;
  return {
    id: food.id,
    name: food.name,
    brand: food.brand,
    category: food.category as FoodCategory,
    cuisine: food.cuisine,
    baseUnit: food.baseUnit as FoodBaseUnit,
    servingLabel: food.servingLabel,
    servingSizeG: food.servingSizeG,
    source: food.source,
    sourceRef: food.sourceRef,
    isVerified: food.isVerified,
    isCustom: food.ownerUserId !== null,
    aliases: food.aliases ?? [],
    diet: (food.diet as FoodDiet | null) ?? null,
    servings: food.servings ?? [],
    providedNutrients: providedNutrientKeys(food.providedNutrients),
    editedAt: food.editedAt?.toISOString() ?? null,
    nutrients: pickNutrients(food),
  };
}

export const getFoodDetail = cache(async (foodItemId: string): Promise<FoodDetail | null> => getFoodDetailForUser(await getHealthUserId(), foodItemId));

// ---------------------------------------------------------------------------
// Nutrition (spec 5)
// ---------------------------------------------------------------------------

// The catalog food behind an entry, in the search-result shape the quantity
// input needs; null once the food has left the catalog (or is no longer
// visible to this user).
export type EntryFood = FoodSearchResult | null;

export type NutritionEntryWithFood = NutritionEntryRow & { food: EntryFood };

const entryFoodColumns = {
  foodId: foodItems.id,
  foodOwner: foodItems.ownerUserId,
  foodCategory: foodItems.category,
  foodBaseUnit: foodItems.baseUnit,
  foodServingLabel: foodItems.servingLabel,
  foodServingSizeG: foodItems.servingSizeG,
  foodCalories: foodItems.calories,
  foodProteinG: foodItems.proteinG,
  foodCarbsG: foodItems.carbsG,
  foodSugarG: foodItems.sugarG,
  foodFatG: foodItems.fatG,
  foodFiberG: foodItems.fiberG,
  foodName: foodItems.name,
  foodBrand: foodItems.brand,
  foodDiet: foodItems.diet,
  foodServings: foodItems.servings,
};

type EntryFoodColumns = { [K in keyof typeof entryFoodColumns]: unknown };

function toEntryFood(row: EntryFoodColumns, userId: string): EntryFood {
  if (typeof row.foodId !== "string") return null;
  if (row.foodOwner !== null && row.foodOwner !== userId) return null;
  return {
    id: row.foodId,
    name: row.foodName as string,
    brand: row.foodBrand as string | null,
    category: row.foodCategory as FoodCategory,
    baseUnit: row.foodBaseUnit as FoodBaseUnit,
    servingLabel: row.foodServingLabel as string | null,
    servingSizeG: row.foodServingSizeG as number | null,
    calories: row.foodCalories as number,
    proteinG: row.foodProteinG as number,
    carbsG: row.foodCarbsG as number,
    sugarG: row.foodSugarG as number,
    fatG: row.foodFatG as number,
    fiberG: row.foodFiberG as number,
    isCustom: row.foodOwner !== null,
    diet: (row.foodDiet as FoodDiet | null) ?? null,
    servings: (row.foodServings as FoodServing[] | null) ?? null,
  };
}

function toEntryRow(entry: FoodEntry, meal: MealLog): NutritionEntryRow {
  return {
    ...pickNutrients(entry),
    id: entry.id,
    mealLogId: meal.id,
    logDate: meal.logDate,
    mealType: meal.mealType as MealType,
    mealNotes: meal.notes,
    mealLoggedAt: (meal.loggedAt ?? meal.createdAt).toISOString(),
    foodItemId: entry.foodItemId,
    foodName: entry.foodName,
    brand: entry.brand,
    quantity: entry.quantity,
    unit: entry.unit as FoodEntryUnit,
    quantityInBase: entry.quantityInBase,
    createdAt: entry.createdAt.toISOString(),
  };
}

// Every entry logged from–to (inclusive) with its meal and catalog food. One
// query; the detail pages derive totals, series, per-meal splits and the
// table from these rows, so they always agree. Snapshots are complete, so the
// food join is only for the row editor.
export async function getNutritionEntriesForUser(userId: string, from: string, to: string): Promise<NutritionEntryWithFood[]> {
  const rows = await db
    .select({ entry: foodEntries, meal: mealLogs, ...entryFoodColumns })
    .from(foodEntries)
    .innerJoin(mealLogs, eq(foodEntries.mealLogId, mealLogs.id))
    .leftJoin(foodItems, eq(foodEntries.foodItemId, foodItems.id))
    .where(
      and(
        eq(mealLogs.userId, userId),
        eq(foodEntries.userId, userId),
        gte(mealLogs.logDate, from),
        lte(mealLogs.logDate, to),
      ),
    )
    .orderBy(desc(mealLogs.logDate), asc(foodEntries.createdAt));

  const cipher = await userCipher(userId);
  return rows.map((row) => ({ ...toEntryRow(row.entry, openNotes(cipher, MEAL, row.meal)), food: toEntryFood(row, userId) }));
}

export const getNutritionEntries = cache(async (from: string, to: string): Promise<NutritionEntryWithFood[]> => getNutritionEntriesForUser(await getHealthUserId(), from, to));


// One meal with its entries, for the composer's edit mode. Null when it
// doesn't exist or isn't the user's.
export async function getMealForEditForUser(userId: string, mealLogId: string): Promise<MealForEdit | null> {
  const [meal] = await db
    .select()
    .from(mealLogs)
    .where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)))
    .limit(1);
  if (!meal) return null;
  const notes = openNotes(await userCipher(userId), MEAL, meal).notes;
  const rows = await db
    .select({ entry: foodEntries, ...entryFoodColumns })
    .from(foodEntries)
    .leftJoin(foodItems, eq(foodEntries.foodItemId, foodItems.id))
    .where(and(eq(foodEntries.mealLogId, meal.id), eq(foodEntries.userId, userId)))
    .orderBy(asc(foodEntries.createdAt));
  return {
    id: meal.id,
    logDate: meal.logDate,
    loggedAt: (meal.loggedAt ?? meal.createdAt).toISOString(),
    mealType: meal.mealType as MealType,
    notes,
    entries: rows.map((row) => ({
      entryId: row.entry.id,
      quantity: row.entry.quantity,
      unit: row.entry.unit as FoodEntryUnit,
      foodName: row.entry.foodName,
      brand: row.entry.brand,
      food: toEntryFood(row, userId),
      snapshot: { ...pickNutrients(row.entry), quantityInBase: row.entry.quantityInBase },
    })),
  };
}

export const getMealForEdit = cache(async (mealLogId: string): Promise<MealForEdit | null> => getMealForEditForUser(await getHealthUserId(), mealLogId));

// The user's latest meal of one type (latest day, then latest saved), for
// the composer's "Repeat last meal" (spec 9 HT-ADD-04).
export async function getLastMealOfTypeForUser(userId: string, mealType: MealType): Promise<MealForEdit | null> {
  const [meal] = await db
    .select({ id: mealLogs.id })
    .from(mealLogs)
    .where(and(eq(mealLogs.userId, userId), eq(mealLogs.mealType, mealType)))
    .orderBy(desc(mealLogs.logDate), desc(mealLogs.createdAt))
    .limit(1);
  return meal ? getMealForEditForUser(userId, meal.id) : null;
}

export const getLastMealOfType = cache(async (mealType: MealType): Promise<MealForEdit | null> => getLastMealOfTypeForUser(await getHealthUserId(), mealType));

// ---------------------------------------------------------------------------
// Activity (spec 7)
// ---------------------------------------------------------------------------

// The weight burn estimates use (latest weigh-in, then the profile, then
// 70 kg), so the dialog's preview matches what the server will store.
export async function getBurnWeightForUser(userId: string): Promise<BurnWeight> {
  const [latest, profile] = await Promise.all([getLatestBodyMetricForUser(userId), getHealthProfileForUser(userId)]);
  return resolveBurnWeight(latest?.weightKg, profile?.currentWeightKg);
}

export const getBurnWeight = cache(async (): Promise<BurnWeight> => getBurnWeightForUser(await getHealthUserId()));

// Every activity entry logged from–to (inclusive), oldest first. The steps
// page, the workouts page and both dashboard cards summarise these rows, so
// their totals always agree.
export async function getActivityLogsForUser(userId: string, from: string, to: string): Promise<ActivityEntryRow[]> {
  const rows = await db
    .select()
    .from(activityLogs)
    .where(and(eq(activityLogs.userId, userId), gte(activityLogs.logDate, from), lte(activityLogs.logDate, to)))
    .orderBy(asc(activityLogs.logDate), asc(activityLogs.createdAt), asc(activityLogs.id));
  const cipher = await userCipher(userId);
  return rows.map((row) => toActivityEntryRow(openNotes(cipher, ACTIVITY, row)));
}

export const getActivityLogs = cache(async (from: string, to: string): Promise<ActivityEntryRow[]> => getActivityLogsForUser(await getHealthUserId(), from, to));

// ---------------------------------------------------------------------------
// Water (spec 6)
// ---------------------------------------------------------------------------

// Every drink logged from–to (inclusive), ordered by loggedAt then id. The
// water page and the dashboard card both summarise these rows with
// summarizeWater, so their totals always agree.
export async function getWaterLogsForUser(userId: string, from: string, to: string): Promise<WaterEntryRow[]> {
  const rows = await db
    .select()
    .from(waterLogs)
    .where(and(eq(waterLogs.userId, userId), gte(waterLogs.logDate, from), lte(waterLogs.logDate, to)))
    .orderBy(asc(waterLogs.loggedAt), asc(waterLogs.id));
  return rows.map((row) => ({
    id: row.id,
    logDate: row.logDate,
    amountMl: row.amountMl,
    loggedAt: row.loggedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  }));
}

export const getWaterLogs = cache(async (from: string, to: string): Promise<WaterEntryRow[]> => getWaterLogsForUser(await getHealthUserId(), from, to));

// ---------------------------------------------------------------------------
// Dashboard (spec 8)
// ---------------------------------------------------------------------------

const sumNumber = (column: SQL | AnyColumn) => sql<number>`coalesce(sum(${column}), 0)`.mapWith(Number);
const workoutFilter = sql`${activityLogs.durationMin} > 0`;

// Everything the dashboard shows for a range, in six queries whatever its
// length: the profile, then per-day sums of food, water and activity over the
// range plus the window before it (for deltas and the weekly workout goal),
// and the weigh-ins in the range plus the last one before it. SQL does the
// summing; buildDashboardData (lib/health/dashboard.ts) shapes the result.
// `anchor` is the last day of the window (`?date=`); it defaults to today.
export async function getHealthDashboardDataForUser(
  userId: string,
  today: string,
  range: HealthRange,
  anchor?: string,
): Promise<HealthDashboardData> {
  const resolved = resolveHealthRange(range, today, anchor ?? today);
  const loadFrom = dashboardLoadFrom(resolved);
  const { from, to } = resolved;

  const foodSums = Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, sumNumber(foodEntries[key])])) as Record<NutrientKey, SQL<number>>;

  const [profile, foodRows, waterRows, activityRows, weights] = await Promise.all([
    getHealthProfileForUser(userId),
    db
      .select({ date: mealLogs.logDate, ...foodSums })
      .from(foodEntries)
      .innerJoin(mealLogs, eq(foodEntries.mealLogId, mealLogs.id))
      .where(
        and(
          eq(mealLogs.userId, userId),
          eq(foodEntries.userId, userId),
          gte(mealLogs.logDate, loadFrom),
          lte(mealLogs.logDate, to),
        ),
      )
      .groupBy(mealLogs.logDate),
    db
      .select({ date: waterLogs.logDate, waterMl: sumNumber(waterLogs.amountMl) })
      .from(waterLogs)
      .where(and(eq(waterLogs.userId, userId), gte(waterLogs.logDate, loadFrom), lte(waterLogs.logDate, to)))
      .groupBy(waterLogs.logDate),
    db
      .select({
        date: activityLogs.logDate,
        steps: sumNumber(activityLogs.steps),
        activeMinutes: sql<number>`coalesce(sum(${activityLogs.durationMin}) filter (where ${workoutFilter}), 0)`.mapWith(Number),
        burned: sql<number>`coalesce(sum(${activityLogs.caloriesBurned}) filter (where ${workoutFilter}), 0)`.mapWith(Number),
        workouts: sql<number>`count(*) filter (where ${workoutFilter})`.mapWith(Number),
      })
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, userId), gte(activityLogs.logDate, loadFrom), lte(activityLogs.logDate, to)))
      .groupBy(activityLogs.logDate),
    getBodyMetricsInRangeForUser(userId, from, to),
  ]);

  const point = (metric: BodyMetric): WeightPoint => ({ date: metric.logDate, weightKg: metric.weightKg });
  return buildDashboardData(
    {
      food: foodRows as DashboardFoodDay[],
      water: waterRows,
      activity: activityRows,
      weighIns: weights.metrics.map(point),
      weightBefore: weights.before ? point(weights.before) : null,
    },
    resolved,
    profile,
  );
}

export const getHealthDashboardData = cache(async (range: HealthRange, anchor?: string): Promise<HealthDashboardData> => getHealthDashboardDataForUser(await getHealthUserId(), await getHealthToday(), range, anchor));

// One day's meals with their entries and totals, for the nutrition pages.
export async function getDailyNutritionForUser(userId: string, date: string): Promise<NutritionSummary<NutritionEntryWithFood>> {
  return summarizeNutrition(await getNutritionEntriesForUser(userId, date, date), date, date);
}

export const getDailyNutrition = cache(
  async (date: string): Promise<NutritionSummary<NutritionEntryWithFood>> =>
    getDailyNutritionForUser(await getHealthUserId(), date),
);

// The newest entries of one metric in a range, for detail tables. Each domain
// reuses its own loader, so the rows match what the pages and cards summarise.
export type HealthEntries =
  | { domain: "nutrition"; rows: NutritionEntryWithFood[] }
  | { domain: "water"; rows: WaterEntryRow[] }
  | { domain: "activity"; rows: ActivityEntryRow[] }
  | { domain: "weight"; rows: BodyMetric[] };

export async function getHealthEntriesForUser(
  userId: string,
  today: string,
  {
    metric,
    range,
    limit = 50,
  }: {
    metric: HealthMetricKey;
    range: HealthRange;
    limit?: number;
  },
): Promise<HealthEntries> {
  const { from, to } = resolveHealthRange(range, today);
  switch (HEALTH_METRICS[metric].domain) {
    case "nutrition": {
      const rows = await getNutritionEntriesForUser(userId, from, to);
      return { domain: "nutrition", rows: rows.slice(0, limit) };
    }
    case "water": {
      const rows = await getWaterLogsForUser(userId, from, to);
      return { domain: "water", rows: [...rows].reverse().slice(0, limit) };
    }
    case "activity": {
      const rows = await getActivityLogsForUser(userId, from, to);
      const matching = metric === "steps" ? rows.filter((row) => row.steps !== null) : rows.filter(isWorkout);
      return { domain: "activity", rows: matching.sort(compareActivityEntriesDesc).slice(0, limit) };
    }
    case "weight": {
      const { metrics } = await getBodyMetricsInRangeForUser(userId, from, to);
      return { domain: "weight", rows: [...metrics].reverse().slice(0, limit) };
    }
  }
}

export async function getHealthEntries(options: Parameters<typeof getHealthEntriesForUser>[2]): Promise<HealthEntries> {
  return getHealthEntriesForUser(await getHealthUserId(), await getHealthToday(), options);
}

// The newest logs of each kind, whatever the range (spec 8 HT-DASH-07): every
// list is a bounded `order by … desc limit n` query, never the whole history.
export type RecentMeal = { id: string; mealType: MealType; items: number; calories: number; loggedAt: string };
export type RecentWater = { id: string; logDate: string; amountMl: number; loggedAt: string };

export type HealthRecentActivity = {
  // Today's meals, earliest first.
  meals: RecentMeal[];
  water: RecentWater[];
  // Steps entries and workouts alike, newest first.
  activity: ActivityEntryRow[];
  latestWeighIn: BodyMetric | null;
};

export const RECENT_LIMITS = { meals: 5, water: 5, activity: 3 } as const;

export async function getHealthRecentActivityForUser(userId: string, today: string): Promise<HealthRecentActivity> {
  const cipher = await userCipher(userId);
  const [meals, water, activity, latestWeighIn] = await Promise.all([
    db
      .select({
        id: mealLogs.id,
        mealType: mealLogs.mealType,
        loggedAt: sql<Date>`coalesce(${mealLogs.loggedAt}, ${mealLogs.createdAt})`.mapWith(mealLogs.createdAt),
        items: sql<number>`count(${foodEntries.id})`.mapWith(Number),
        calories: sumNumber(foodEntries.calories),
      })
      .from(mealLogs)
      .leftJoin(foodEntries, eq(foodEntries.mealLogId, mealLogs.id))
      .where(and(eq(mealLogs.userId, userId), eq(mealLogs.logDate, today)))
      .groupBy(mealLogs.id)
      .orderBy(sql`coalesce(${mealLogs.loggedAt}, ${mealLogs.createdAt})`, asc(mealLogs.id))
      .limit(RECENT_LIMITS.meals),
    db
      .select({ id: waterLogs.id, logDate: waterLogs.logDate, amountMl: waterLogs.amountMl, loggedAt: waterLogs.loggedAt })
      .from(waterLogs)
      .where(eq(waterLogs.userId, userId))
      .orderBy(desc(waterLogs.loggedAt), desc(waterLogs.id))
      .limit(RECENT_LIMITS.water),
    db
      .select()
      .from(activityLogs)
      .where(eq(activityLogs.userId, userId))
      .orderBy(
        desc(activityLogs.logDate),
        sql`coalesce(${activityLogs.loggedAt}, ${activityLogs.createdAt}) desc`,
        desc(activityLogs.id),
      )
      .limit(RECENT_LIMITS.activity),
    getLatestBodyMetricForUser(userId),
  ]);

  return {
    meals: meals.map((meal) => ({
      id: meal.id,
      mealType: meal.mealType as MealType,
      items: meal.items,
      calories: meal.calories,
      loggedAt: meal.loggedAt.toISOString(),
    })),
    water: water.map((row) => ({ ...row, loggedAt: row.loggedAt.toISOString() })),
    activity: activity.map((row) => toActivityEntryRow(openNotes(cipher, ACTIVITY, row))),
    latestWeighIn,
  };
}

export const getHealthRecentActivity = cache(async (today: string): Promise<HealthRecentActivity> => getHealthRecentActivityForUser(await getHealthUserId(), today));
