import { cache } from "react";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, max, or, sql } from "drizzle-orm";

import { getCurrentUserId } from "@/lib/auth-session";
import { db } from "@/lib/db";
import { toActivityEntryRow, type ActivityEntryRow } from "@/lib/health/activity";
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
import type { FoodBaseUnit, FoodCategory, FoodEntryUnit, MealType } from "@/lib/health/constants";
import { escapeLike, normalizeSearchQuery, type FoodSearchResult } from "@/lib/health/food-ranking";
import { eachDayIso } from "@/lib/health/dates";
import { pickNutrients, type Nutrients } from "@/lib/health/nutrients";
import type { MealForEdit, NutritionEntryRow } from "@/lib/health/nutrition";
import type { DailyTotals, WeightPoint } from "@/lib/health/progress";
import type { WaterEntryRow } from "@/lib/health/water";

// Read helpers for the health module. Every function derives the user from the
// session (redirecting to /login without one), so data is always owner-scoped.

// The signed-in user's profile, or null before onboarding has created one.
// Wrapped in cache() so the health layout and a page can both call it in the
// same request without a second query.
export const getHealthProfile = cache(async (): Promise<HealthProfile | null> => {
  const userId = await getCurrentUserId();
  const profile = await db.query.healthProfiles.findFirst({
    where: eq(healthProfiles.userId, userId),
  });
  return profile ?? null;
});

// The most recent weigh-in by date, or null.
export const getLatestBodyMetric = cache(async (): Promise<BodyMetric | null> => {
  const userId = await getCurrentUserId();
  const [row] = await db
    .select()
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(desc(bodyMetrics.logDate))
    .limit(1);
  return row ?? null;
});

// Weigh-ins dated from–to (inclusive, oldest first) plus the last one before
// `from`, which the weight page uses as the range's starting point.
export const getBodyMetricsInRange = cache(
  async (from: string, to: string): Promise<{ metrics: BodyMetric[]; before: BodyMetric | null }> => {
    const userId = await getCurrentUserId();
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
    return { metrics, before: before ?? null };
  },
);

// Every weigh-in as (date, kg), oldest first. One row per day, so even years
// of history stay small; goal progress needs the very first weigh-in.
export const getWeightHistory = cache(async (): Promise<WeightPoint[]> => {
  const userId = await getCurrentUserId();
  const rows = await db
    .select({ date: bodyMetrics.logDate, weightKg: bodyMetrics.weightKg })
    .from(bodyMetrics)
    .where(eq(bodyMetrics.userId, userId))
    .orderBy(asc(bodyMetrics.logDate));
  return rows;
});

// Calories eaten, steps walked, calories burned (estimated) and water drunk
// per day from–to (inclusive), with a zero row for every day that has no data.
export const getDailyInsightTotals = cache(async (from: string, to: string): Promise<DailyTotals[]> => {
  const userId = await getCurrentUserId();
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
});

// ---------------------------------------------------------------------------
// Food catalog (spec 4)
// ---------------------------------------------------------------------------

// Foods the user can search: the shared catalog and their own custom foods.
export const getFoodCatalogSummary = cache(async (): Promise<{ globalFoods: number; customFoods: number }> => {
  const userId = await getCurrentUserId();
  const [globalFoods, customFoods] = await Promise.all([
    db.$count(foodItems, isNull(foodItems.ownerUserId)),
    db.$count(foodItems, eq(foodItems.ownerUserId, userId)),
  ]);
  return { globalFoods, customFoods };
});

// The user's own import runs, newest first.
export const getRecentFoodImportBatches = cache(async (limit = 10): Promise<FoodImportBatch[]> => {
  const userId = await getCurrentUserId();
  return db
    .select()
    .from(foodImportBatches)
    .where(eq(foodImportBatches.userId, userId))
    .orderBy(desc(foodImportBatches.createdAt))
    .limit(limit);
});

// The foods the user logged most recently (one row per food), for the food
// combobox's empty state. Empty until meal logging (spec 5) writes entries.
export const getRecentFoods = cache(async (limit = 5): Promise<FoodSearchResult[]> => {
  const userId = await getCurrentUserId();
  const recent = db
    .select({ foodItemId: foodEntries.foodItemId, lastAt: max(foodEntries.createdAt).as("lastAt") })
    .from(foodEntries)
    .where(and(eq(foodEntries.userId, userId), isNotNull(foodEntries.foodItemId)))
    .groupBy(foodEntries.foodItemId)
    .orderBy(desc(max(foodEntries.createdAt)))
    .limit(limit)
    .as("recent");

  const rows = await db
    .select({
      id: foodItems.id,
      name: foodItems.name,
      brand: foodItems.brand,
      category: foodItems.category,
      baseUnit: foodItems.baseUnit,
      servingLabel: foodItems.servingLabel,
      servingSizeG: foodItems.servingSizeG,
      calories: foodItems.calories,
      proteinG: foodItems.proteinG,
      carbsG: foodItems.carbsG,
      sugarG: foodItems.sugarG,
      fatG: foodItems.fatG,
      fiberG: foodItems.fiberG,
      ownerUserId: foodItems.ownerUserId,
    })
    .from(recent)
    .innerJoin(foodItems, eq(foodItems.id, recent.foodItemId))
    // A food that was since made private to someone else must not leak.
    .where(or(isNull(foodItems.ownerUserId), eq(foodItems.ownerUserId, userId)))
    .orderBy(desc(recent.lastAt));

  return rows.map(({ ownerUserId, ...row }) => ({
    ...row,
    category: row.category as FoodCategory,
    baseUnit: row.baseUnit as FoodBaseUnit,
    isCustom: ownerUserId !== null,
  }));
});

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

export const getFoodCatalogPage = cache(
  async (filters: {
    query: string | null;
    category: FoodCategory | null;
    scope: FoodCatalogScope;
    page: number;
    pageSize: number;
  }): Promise<FoodCatalogPage> => {
    const userId = await getCurrentUserId();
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
      query ? sql`${foodItems.searchText} ilike ${`%${escapeLike(query)}%`} escape '\\'` : undefined,
    );

    const total = await db.$count(foodItems, where);
    const pageCount = Math.max(1, Math.ceil(total / filters.pageSize));
    const page = Math.min(Math.max(1, filters.page), pageCount);

    const rows = await db
      .select({
        id: foodItems.id,
        name: foodItems.name,
        brand: foodItems.brand,
        category: foodItems.category,
        baseUnit: foodItems.baseUnit,
        servingLabel: foodItems.servingLabel,
        servingSizeG: foodItems.servingSizeG,
        calories: foodItems.calories,
        proteinG: foodItems.proteinG,
        carbsG: foodItems.carbsG,
        sugarG: foodItems.sugarG,
        fatG: foodItems.fatG,
        fiberG: foodItems.fiberG,
        ownerUserId: foodItems.ownerUserId,
      })
      .from(foodItems)
      .where(where)
      .orderBy(asc(foodItems.nameNormalized), asc(foodItems.brand), asc(foodItems.id))
      .limit(filters.pageSize)
      .offset((page - 1) * filters.pageSize);

    return {
      rows: rows.map(({ ownerUserId, ...row }) => ({
        ...row,
        category: row.category as FoodCategory,
        baseUnit: row.baseUnit as FoodBaseUnit,
        isCustom: ownerUserId !== null,
      })),
      total,
      page,
      pageCount,
      pageSize: filters.pageSize,
    };
  },
);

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
  nutrients: Nutrients;
};

export const getFoodDetail = cache(async (foodItemId: string): Promise<FoodDetail | null> => {
  if (!foodItemId || foodItemId.length > 64) return null;
  const userId = await getCurrentUserId();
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
    nutrients: pickNutrients(food),
  };
});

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
    mealCreatedAt: meal.createdAt.toISOString(),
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
export const getNutritionEntries = cache(async (from: string, to: string): Promise<NutritionEntryWithFood[]> => {
  const userId = await getCurrentUserId();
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

  return rows.map((row) => ({ ...toEntryRow(row.entry, row.meal), food: toEntryFood(row, userId) }));
});


// One meal with its entries, for the composer's edit mode. Null when it
// doesn't exist or isn't the user's.
export const getMealForEdit = cache(async (mealLogId: string): Promise<MealForEdit | null> => {
  const userId = await getCurrentUserId();
  const [meal] = await db
    .select()
    .from(mealLogs)
    .where(and(eq(mealLogs.id, mealLogId), eq(mealLogs.userId, userId)))
    .limit(1);
  if (!meal) return null;
  const rows = await db
    .select({ entry: foodEntries, ...entryFoodColumns })
    .from(foodEntries)
    .leftJoin(foodItems, eq(foodEntries.foodItemId, foodItems.id))
    .where(and(eq(foodEntries.mealLogId, meal.id), eq(foodEntries.userId, userId)))
    .orderBy(asc(foodEntries.createdAt));
  return {
    id: meal.id,
    logDate: meal.logDate,
    mealType: meal.mealType as MealType,
    notes: meal.notes,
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
});

// ---------------------------------------------------------------------------
// Activity (spec 7)
// ---------------------------------------------------------------------------

// The weight burn estimates use (latest weigh-in, then the profile, then
// 70 kg), so the dialog's preview matches what the server will store.
export const getBurnWeight = cache(async (): Promise<BurnWeight> => {
  const [latest, profile] = await Promise.all([getLatestBodyMetric(), getHealthProfile()]);
  return resolveBurnWeight(latest?.weightKg, profile?.currentWeightKg);
});

// Every activity entry logged from–to (inclusive), oldest first. The steps
// page, the workouts page and both dashboard cards summarise these rows, so
// their totals always agree.
export const getActivityLogs = cache(async (from: string, to: string): Promise<ActivityEntryRow[]> => {
  const userId = await getCurrentUserId();
  const rows = await db
    .select()
    .from(activityLogs)
    .where(and(eq(activityLogs.userId, userId), gte(activityLogs.logDate, from), lte(activityLogs.logDate, to)))
    .orderBy(asc(activityLogs.logDate), asc(activityLogs.createdAt), asc(activityLogs.id));
  return rows.map(toActivityEntryRow);
});

// ---------------------------------------------------------------------------
// Water (spec 6)
// ---------------------------------------------------------------------------

// Every drink logged from–to (inclusive), ordered by loggedAt then id. The
// water page and the dashboard card both summarise these rows with
// summarizeWater, so their totals always agree.
export const getWaterLogs = cache(async (from: string, to: string): Promise<WaterEntryRow[]> => {
  const userId = await getCurrentUserId();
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
});
