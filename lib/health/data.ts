import { cache } from "react";
import { and, asc, desc, eq, gte, isNotNull, isNull, lt, lte, max, or, sql } from "drizzle-orm";

import { getCurrentUserId } from "@/lib/auth-session";
import { db } from "@/lib/db";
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
  type FoodImportBatch,
  type HealthProfile,
} from "@/lib/db/schema";
import type { FoodBaseUnit, FoodCategory } from "@/lib/health/constants";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import { eachDayIso } from "@/lib/health/dates";
import type { DailyTotals, WeightPoint } from "@/lib/health/progress";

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

// Calories eaten, steps walked and water drunk per day from–to (inclusive),
// with a zero row for every day that has no data.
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
      .select({ date: activityLogs.logDate, total: sql<number>`coalesce(sum(${activityLogs.steps}), 0)`.mapWith(Number) })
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
  const water = toMap(waterRows);

  return eachDayIso(from, to).map((date) => ({
    date,
    calories: calories.get(date) ?? 0,
    steps: steps.get(date) ?? 0,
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
