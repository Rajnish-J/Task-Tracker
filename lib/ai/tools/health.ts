import { and, eq } from "drizzle-orm";
import { z } from "zod";

import {
  bool,
  clearList,
  date,
  fail,
  given,
  keeper,
  num,
  ok,
  oneOf,
  str,
  text,
  tool,
  type Change,
  type ChatToolDef,
  type Input,
  type ToolContext,
  type ToolResult,
} from "@/lib/ai/tools/shared";
import { db } from "@/lib/db";
import { activityLogs, bodyMetrics, foodEntries, mealLogs, waterLogs } from "@/lib/db/schema";
import { toActivityEntryRow } from "@/lib/health/activity";
import { HEALTH_TARGET_KEYS, storedTargets, wasEstimatedFromSteps, type HealthTargets } from "@/lib/health/calculations";
import {
  ACTIVITY_TYPE_LABELS,
  ACTIVITY_TYPE_VALUES,
  FOOD_BASE_UNIT_VALUES,
  FOOD_CATEGORY_VALUES,
  FOOD_ENTRY_UNIT_VALUES,
  HEALTH_PROFILE_DEFAULTS,
  HEALTH_RANGE_VALUES,
  INTENSITY_VALUES,
  MEAL_TYPE_LABELS,
  MEAL_TYPE_VALUES,
  type ActivityType,
  type HealthGoal,
  type MealType,
  type Sex,
} from "@/lib/health/constants";
import {
  getActivityLogsForUser,
  getBodyMetricsInRangeForUser,
  getDailyInsightTotalsForUser,
  getDailyNutritionForUser,
  getFoodDetailForUser,
  getHealthDashboardDataForUser,
  getHealthProfileForUser,
  getWaterLogsForUser,
  getWeightHistoryForUser,
} from "@/lib/health/data";
import { addDaysIso, formatIsoDate, timeOfDayIn } from "@/lib/health/dates";
import { HealthValidationError } from "@/lib/health/errors";
import { searchFoods } from "@/lib/health/food-search";
import { resolveLoggedAt } from "@/lib/health/log-time";
import {
  addActivityCore,
  addWaterCore,
  createCustomFoodCore,
  createMealLogCore,
  deleteActivityCore,
  deleteBodyMetricCore,
  deleteFoodEntryCore,
  deleteMealLogCore,
  deleteWaterCore,
  repeatMealsCore,
  saveBodyMetricCore,
  updateActivityCore,
  updateFoodCore,
  updateFoodEntryCore,
  updateHealthSettingsCore,
  updateWaterCore,
} from "@/lib/health/mutations";
import { NUTRIENT_KEYS, type Nutrients } from "@/lib/health/nutrients";
import { buildInsights, goalProgress, INSIGHT_WINDOW_DAYS } from "@/lib/health/progress";
import { buildQuickFood } from "@/lib/health/quick-food";
import { ACTIVITY, openMetric, openNotes } from "@/lib/health/sealing";
import {
  activityLogSchema,
  bodyMetricSchema,
  cuidSchema,
  foodItemSchema,
  healthRangeSchema,
  isoDateSchema,
  mealLogSchema,
  repeatMealsSchema,
  targetsSchemaFor,
  updateFoodEntrySchema,
  updateWaterSchema,
  waterLogSchema,
} from "@/lib/health/validation";
import { userCipher } from "@/lib/security/cipher";

// The assistant's health tools (CHAT-TRACK-02). Each one runs the same schema
// and the same function as the app's own form, for the session's user.

const time = text("HH:mm, if the user said when");
const mealType = oneOf(MEAL_TYPE_VALUES);
const unit = oneOf(FOOD_ENTRY_UNIT_VALUES);
const macros = { calories: num, proteinG: num, carbsG: num, fatG: num, fiberG: num, sugarG: num };

const ENTRY_TYPES = ["meal", "food_entry", "drink", "activity", "weigh_in"] as const;

export const HEALTH_TOOLS: ChatToolDef[] = [
  tool("get_health_day", "One day's meals, drinks, activities and weigh-in with ids, and totals against targets.", {
    date,
  }),
  tool("get_health_report", "Daily averages over a range, goal progress and insights.", {
    range: oneOf(HEALTH_RANGE_VALUES),
    endDate: date,
  }),
  tool("get_weight_history", "Weigh-ins with ids, newest first. Default: 90 days.", { from: date, to: date }),
  tool("find_foods", "Search foods by name, with values per 100 g/ml. Call before log_meal.", { query: str }, ["query"]),
  tool(
    "log_meal",
    "Log what the user ate, all foods in one call.",
    {
      mealType,
      date,
      time,
      notes: str,
      entries: {
        type: "array",
        items: {
          type: "object",
          properties: {
            foodItemId: text("From find_foods"),
            quantity: num,
            unit,
            name: text("Only for a food not in find_foods, with the calories the user stated for what they ate"),
            ...macros,
          },
          additionalProperties: false,
        },
      },
    },
    ["mealType", "entries"],
  ),
  tool(
    "update_food_entry",
    "Change a logged food's amount, or move it to another meal.",
    { entryId: str, quantity: num, unit, mealType },
    ["entryId"],
  ),
  tool(
    "repeat_meals",
    "Copy all meals of one day to another (default today).",
    { fromDate: date, toDate: date, confirm: { ...bool, description: "True once the user agreed to add to a day that has meals" } },
    ["fromDate"],
  ),
  tool("save_water", "Log a drink, or correct one with waterId.", { amountMl: num, waterId: str, date, time }, ["amountMl"]),
  tool("save_activity", "Log steps or a workout, or edit one with activityId.", {
    activityId: str,
    type: oneOf(ACTIVITY_TYPE_VALUES),
    steps: num,
    durationMin: num,
    distanceKm: num,
    intensity: oneOf(INTENSITY_VALUES),
    caloriesBurned: { ...num, description: "Only if the user stated it" },
    date,
    time,
    notes: str,
    clear: clearList(["steps", "durationMin", "distanceKm", "caloriesBurned", "notes"]),
  }),
  tool("log_weight", "Save the day's weigh-in or measurements. One per day; fields left out are kept.", {
    weightKg: num,
    bodyFatPct: num,
    waistCm: num,
    chestCm: num,
    hipCm: num,
    date,
    time,
    notes: str,
    clear: clearList(["bodyFatPct", "waistCm", "chestCm", "hipCm", "notes"]),
  }),
  tool("save_custom_food", "Create the user's own food, or edit one with foodItemId. Values per 100 g/ml, from the user only.", {
    foodItemId: str,
    name: str,
    brand: str,
    category: oneOf(FOOD_CATEGORY_VALUES),
    baseUnit: oneOf(FOOD_BASE_UNIT_VALUES),
    ...macros,
    servingLabel: text('e.g. "1 cup"'),
    servingAmount: { ...num, description: "g or ml in one serving" },
  }),
  tool(
    "update_health_targets",
    "Change daily targets.",
    Object.fromEntries(HEALTH_TARGET_KEYS.map((key) => [key, num])),
  ),
  tool(
    "delete_health_entry",
    "Delete one entry by its id.",
    { entryType: oneOf(ENTRY_TYPES), id: str },
    ["entryType", "id"],
  ),
];

const SETUP_NEEDED =
  "The user has not set up the health tracker yet. Tell them to do it first at [Health setup](/health/onboarding).";

async function loadProfile(uid: string) {
  const profile = await getHealthProfileForUser(uid);
  if (!profile?.onboardingCompletedAt) throw new HealthValidationError("invalid", SETUP_NEEDED);
  return profile;
}

type Profile = Awaited<ReturnType<typeof loadProfile>>;

const round = (value: number) => Math.round(value * 10) / 10;

const mainNutrients = (n: Nutrients) => ({
  calories: Math.round(n.calories),
  proteinG: round(n.proteinG),
  carbsG: round(n.carbsG),
  fatG: round(n.fatG),
  fiberG: round(n.fiberG),
  sugarG: round(n.sugarG),
});

// When a log happened, as the app's own dialogs work it out.
function loggedAtFor({ today, timeZone }: ToolContext, logDate: string, at?: string) {
  const resolved = resolveLoggedAt({ logDate, time: at, today, timeZone });
  if (!resolved.ok) throw new HealthValidationError("invalid", resolved.message);
  return resolved.loggedAt;
}

const pastDate = (value: unknown, today: string) => {
  const day = value === undefined ? today : isoDateSchema.parse(value);
  if (day > today) throw new HealthValidationError("invalid", "That day hasn't happened yet.");
  return day;
};

async function readDay({ uid, today, timeZone }: ToolContext, input: Input, profile: Profile) {
  const day = pastDate(input.date, today);
  const [food, drinks, activities, weights] = await Promise.all([
    getDailyNutritionForUser(uid, day),
    getWaterLogsForUser(uid, day, day),
    getActivityLogsForUser(uid, day, day),
    getBodyMetricsInRangeForUser(uid, day, day),
  ]);
  const at = (instant: string) => timeOfDayIn(new Date(instant), timeZone);
  const weighIn = weights.metrics[0];
  return {
    date: day,
    eaten: mainNutrients(food.totals),
    waterMl: drinks.reduce((sum, drink) => sum + drink.amountMl, 0),
    steps: activities.reduce((sum, entry) => sum + (entry.steps ?? 0), 0),
    targets: storedTargets(profile),
    meals: food.days.flatMap(({ meals }) =>
      meals.map((meal) => ({
        mealId: meal.id,
        type: meal.mealType,
        time: at(meal.loggedAt),
        calories: Math.round(meal.totals.calories),
        notes: meal.notes ?? undefined,
        entries: meal.entries.map((entry) => ({
          entryId: entry.id,
          food: entry.foodName,
          quantity: entry.quantity,
          unit: entry.unit,
          calories: Math.round(entry.calories),
          proteinG: round(entry.proteinG),
        })),
      })),
    ),
    drinks: drinks.map((drink) => ({ waterId: drink.id, amountMl: drink.amountMl, time: at(drink.loggedAt) })),
    activities: activities.map((entry) =>
      given({
        activityId: entry.id,
        type: entry.type,
        steps: entry.steps,
        durationMin: entry.durationMin,
        distanceKm: entry.distanceKm,
        caloriesBurned: entry.caloriesBurned,
        notes: entry.notes,
      }),
    ),
    weighIn: weighIn && describeMetric(weighIn),
  };
}

const describeMetric = (metric: Awaited<ReturnType<typeof getBodyMetricsInRangeForUser>>["metrics"][number]) =>
  given({
    weighInId: metric.id,
    date: metric.logDate,
    weightKg: metric.weightKg,
    bodyFatPct: metric.bodyFatPct,
    waistCm: metric.waistCm,
    chestCm: metric.chestCm,
    hipCm: metric.hipCm,
    notes: metric.notes,
  });

async function readReport({ uid, today }: ToolContext, input: Input, profile: Profile) {
  const range = healthRangeSchema.parse(input.range ?? "7d");
  const end = pastDate(input.endDate, today);
  const [data, history, daily] = await Promise.all([
    getHealthDashboardDataForUser(uid, today, range, end),
    getWeightHistoryForUser(uid),
    getDailyInsightTotalsForUser(uid, addDaysIso(today, -(INSIGHT_WINDOW_DAYS - 1)), today),
  ]);
  const rounded = (sums: Record<string, number>) =>
    Object.fromEntries(Object.entries(sums).map(([key, value]) => [key, round(value)]));
  return {
    from: data.range.from,
    to: data.range.to,
    hasLogs: data.hasLogs,
    dailyAverages: rounded(data.averages),
    totals: rounded(data.totals),
    previousPeriodTotals: rounded(data.previousTotals),
    weightChangeKg: data.weightChangeKg,
    targets: storedTargets(profile),
    goal: goalProgress(
      {
        goal: (profile.goal ?? HEALTH_PROFILE_DEFAULTS.goal) as HealthGoal,
        targetWeightKg: profile.targetWeightKg ?? null,
        weeklyRateKg: profile.weeklyRateKg ?? HEALTH_PROFILE_DEFAULTS.weeklyRateKg,
      },
      history,
    ),
    insightsLast7Days: buildInsights(daily, {
      calorieTarget: profile.calorieTarget ?? null,
      stepTarget: profile.stepTarget ?? HEALTH_PROFILE_DEFAULTS.stepTarget,
      waterTargetMl: profile.waterTargetMl ?? HEALTH_PROFILE_DEFAULTS.waterTargetMl,
    }).map(({ label, text: said }) => ({ label, text: said })),
  };
}

const MAX_WEIGH_INS = 60;
const MAX_FOODS = 8;

async function findFoods(uid: string, input: Input) {
  const foods = await searchFoods(uid, z.string().parse(input.query), MAX_FOODS);
  return {
    valuesPer: "100 g or ml",
    foods: foods.map((food) =>
      given({
        foodItemId: food.id,
        name: food.name,
        brand: food.brand,
        unit: food.baseUnit,
        calories: Math.round(food.calories),
        proteinG: round(food.proteinG),
        carbsG: round(food.carbsG),
        fatG: round(food.fatG),
        // One "piece" is this serving.
        piece: food.servingSizeG ? `${food.servingLabel ?? "1 serving"} = ${food.servingSizeG} ${food.baseUnit}` : null,
        ownFood: food.isCustom || null,
      }),
    ),
  };
}

// A food the user described instead of picking: the values are for what they
// ate, so it is logged as one serving, or as the weight they gave.
function mealEntry(raw: unknown) {
  const entry = z.record(z.string(), z.unknown()).parse(raw);
  const { foodItemId, quantity, unit: entryUnit } = entry;
  if (foodItemId) {
    // "2" could be 2 g or 2 pieces, and a wrong guess is saved without a question.
    if (quantity !== undefined && !entryUnit) {
      throw new HealthValidationError("invalid", `Give the unit of ${quantity}: ${FOOD_ENTRY_UNIT_VALUES.join(", ")}.`);
    }
    return { foodItemId, quantity: quantity ?? 1, unit: entryUnit ?? "piece" };
  }
  const name = z.string({ error: "Give a foodItemId from find_foods, or a name with its calories." }).parse(entry.name);
  const weighed = quantity !== undefined && (entryUnit === "g" || entryUnit === "ml");
  const pieces = weighed ? 1 : Number(quantity ?? 1);
  const built = buildQuickFood({
    name,
    basis: "serving",
    baseUnit: entryUnit === "ml" ? "ml" : "g",
    servingSize: weighed ? String(quantity) : "",
    ...Object.fromEntries(
      Object.keys(macros)
        .filter((key) => entry[key] !== undefined)
        // Stated for everything they ate, not for each piece of it.
        .map((key) => [key, String(Number(entry[key]) / (pieces > 0 ? pieces : 1))]),
    ),
  });
  if (!built.ok) {
    const [field, message] = Object.entries(built.fieldErrors)[0];
    throw new HealthValidationError(
      "invalid",
      field === "calories" && entry.calories === undefined
        ? `${name} has no calories. Find it with find_foods, or ask the user for its calories. Do not estimate.`
        : `${name}: ${message}`,
    );
  }
  return { quickFood: built.food, quantity: weighed ? quantity : pieces, unit: weighed ? entryUnit : "piece" };
}

async function logMeal(context: ToolContext, input: Input, profile: Profile) {
  const { uid, today } = context;
  const values = mealLogSchema(today).parse({
    logDate: input.date ?? today,
    time: input.time,
    mealType: input.mealType,
    notes: input.notes,
    entries: z.array(z.unknown()).parse(input.entries).map(mealEntry),
  });
  const saved = await createMealLogCore(uid, values, loggedAtFor(context, values.logDate, values.time));
  const day = await getDailyNutritionForUser(uid, values.logDate);
  const meal = day.days.flatMap(({ meals }) => meals).find(({ id }) => id === saved.mealLogId);
  return ok({
    mealId: saved.mealLogId,
    mealType: values.mealType,
    date: values.logDate,
    foods: saved.entryCount,
    mealCalories: meal ? Math.round(meal.totals.calories) : undefined,
    dayTotals: mainNutrients(day.totals),
    calorieTarget: profile.calorieTarget,
    alreadyLogged: saved.duplicate || undefined,
  });
}

// One of the user's logged foods with its meal, or undefined.
async function findEntry(uid: string, entryId: string) {
  const [found] = await db
    .select({
      id: foodEntries.id,
      name: foodEntries.foodName,
      quantity: foodEntries.quantity,
      unit: foodEntries.unit,
      calories: foodEntries.calories,
      mealType: mealLogs.mealType,
      logDate: mealLogs.logDate,
    })
    .from(foodEntries)
    .innerJoin(mealLogs, eq(mealLogs.id, foodEntries.mealLogId))
    .where(and(eq(foodEntries.id, entryId), eq(foodEntries.userId, uid), eq(mealLogs.userId, uid)));
  return found;
}

const gone = (what: string) => new HealthValidationError("not_found", `That ${what} no longer exists.`);

async function updateEntry(uid: string, input: Input) {
  const stored = await findEntry(uid, cuidSchema().parse(input.entryId));
  if (!stored) throw gone("entry");
  const values = updateFoodEntrySchema.parse({
    entryId: stored.id,
    quantity: input.quantity ?? stored.quantity,
    unit: input.unit ?? stored.unit,
    mealType: input.mealType ?? stored.mealType,
  });
  await updateFoodEntryCore(uid, values);
  return ok({
    ok: true,
    food: stored.name,
    quantity: values.quantity,
    unit: values.unit,
    mealType: values.mealType,
    date: stored.logDate,
  });
}

async function repeatMeals({ uid, today }: ToolContext, input: Input) {
  const values = repeatMealsSchema(today).parse({
    fromDate: input.fromDate,
    toDate: input.toDate ?? today,
    confirm: input.confirm ?? false,
  });
  const result = await repeatMealsCore(uid, values);
  if (result.status === "needs_confirm") {
    const meals = `${result.existingMeals} meal${result.existingMeals === 1 ? "" : "s"}`;
    return fail(
      `Nothing copied: ${values.toDate} already has ${meals}. Ask the user whether to add to it, then call again with confirm true.`,
    );
  }
  return ok({ date: values.toDate, meals: result.mealCount, foods: result.entryCount });
}

async function saveWater(context: ToolContext, input: Input, profile: Profile) {
  const { uid, today } = context;
  let saved;
  if (input.waterId) {
    saved = await updateWaterCore(uid, updateWaterSchema.parse({ id: input.waterId, amountMl: input.amountMl }));
  } else {
    const values = waterLogSchema(today).parse({ amountMl: input.amountMl, logDate: input.date, time: input.time });
    saved = await addWaterCore(uid, values, loggedAtFor(context, values.logDate, values.time));
  }
  return ok({
    waterId: saved.id,
    date: saved.logDate,
    amountMl: saved.amountMl,
    dayTotalMl: saved.dayTotalMl,
    targetMl: profile.waterTargetMl,
    warning: saved.warning ? "That is a lot of water for one day." : undefined,
  });
}

// One of the user's activities, or undefined.
async function findActivity(uid: string, id: string) {
  const [row] = await db
    .select()
    .from(activityLogs)
    .where(and(eq(activityLogs.id, id), eq(activityLogs.userId, uid)));
  return row && toActivityEntryRow(openNotes(await userCipher(uid), ACTIVITY, row));
}

async function saveActivity(context: ToolContext, input: Input) {
  const { uid, today, timeZone } = context;
  const stored = input.activityId ? await findActivity(uid, cuidSchema().parse(input.activityId)) : undefined;
  if (input.activityId && !stored) throw gone("activity");
  const keep = keeper(input);
  const values = activityLogSchema(today).parse({
    id: stored?.id,
    logDate: input.date ?? stored?.logDate ?? today,
    time: input.time,
    type: input.type ?? stored?.type,
    steps: keep("steps", stored?.steps),
    durationMin: keep("durationMin", stored?.durationMin),
    distanceKm: keep("distanceKm", stored?.distanceKm),
    intensity: input.intensity ?? stored?.intensity,
    // An estimate is worked out again; only a number the user gave is kept.
    caloriesBurned: keep("caloriesBurned", stored?.caloriesBurnedManual ? stored.caloriesBurned : undefined),
    estimateFromSteps: stored ? wasEstimatedFromSteps(stored) : false,
    notes: keep("notes", stored?.notes),
  });
  let saved;
  if (stored) {
    // Its time of day stays with it when only the day changes.
    const moved = values.logDate !== stored.logDate && stored.loggedAt;
    const at = values.time ?? (moved ? timeOfDayIn(new Date(moved), timeZone) : undefined);
    saved = await updateActivityCore(uid, values, at ? loggedAtFor(context, values.logDate, at) : undefined);
  } else {
    saved = await addActivityCore(uid, values, loggedAtFor(context, values.logDate, values.time));
  }
  return ok({
    activityId: saved.id,
    type: saved.type,
    date: saved.logDate,
    steps: values.steps ?? undefined,
    durationMin: values.durationMin ?? undefined,
    caloriesBurned: saved.caloriesBurned ?? undefined,
  });
}

async function logWeight(context: ToolContext, input: Input) {
  const { uid, today } = context;
  const day = pastDate(input.date, today);
  // One weigh-in a day: saving replaces all of it, so what is stored is sent back.
  const [stored] = (await getBodyMetricsInRangeForUser(uid, day, day)).metrics;
  const keep = keeper(input);
  const values = bodyMetricSchema(today).parse({
    logDate: day,
    time: input.time,
    weightKg: input.weightKg ?? stored?.weightKg,
    bodyFatPct: keep("bodyFatPct", stored?.bodyFatPct),
    waistCm: keep("waistCm", stored?.waistCm),
    chestCm: keep("chestCm", stored?.chestCm),
    hipCm: keep("hipCm", stored?.hipCm),
    notes: keep("notes", stored?.notes),
  });
  const saved = await saveBodyMetricCore(uid, values, loggedAtFor(context, day, values.time));
  return ok({
    weighInId: saved.metric.id,
    date: day,
    weightKg: saved.metric.weightKg,
    changeSinceLastKg: saved.deltaKg,
    replaced: Boolean(stored),
  });
}

async function saveFood(uid: string, input: Input) {
  const stored = input.foodItemId ? await getFoodDetailForUser(uid, z.string().parse(input.foodItemId)) : null;
  if (input.foodItemId && !stored) throw gone("food");
  // The catalog is shared by everyone, so it is not the assistant's to change.
  if (stored && !stored.isCustom) {
    return fail("That is a catalog food shared by all users. Create the user's own food instead.");
  }
  const label = input.servingLabel ?? stored?.servingLabel;
  const amount = input.servingAmount === undefined ? stored?.servingSizeG : Number(input.servingAmount);
  const changedServing = input.servingLabel !== undefined || input.servingAmount !== undefined;
  if (changedServing && !amount) return fail("Ask the user how many g or ml one serving is.");
  const provided = NUTRIENT_KEYS.filter((key) => input[key] !== undefined || stored?.providedNutrients.includes(key));
  const values = foodItemSchema.parse({
    ...stored?.nutrients,
    name: input.name ?? stored?.name,
    brand: input.brand ?? stored?.brand,
    category: input.category ?? stored?.category,
    cuisine: stored?.cuisine,
    baseUnit: input.baseUnit ?? stored?.baseUnit ?? "g",
    ...Object.fromEntries(NUTRIENT_KEYS.filter((key) => input[key] !== undefined).map((key) => [key, input[key]])),
    diet: stored?.diet,
    aliases: stored?.aliases,
    servingLabel: amount ? (label ?? "1 serving") : null,
    servingSizeG: amount,
    servings: changedServing
      ? [{ label: label ?? "1 serving", amountG: amount }]
      : stored?.servings.length
        ? stored.servings
        : null,
    providedNutrients: provided,
  });
  const saved = stored ? await updateFoodCore(uid, stored.id, values) : await createCustomFoodCore(uid, values);
  return ok({ foodItemId: saved.id, name: saved.name, caloriesPer100: saved.calories });
}

async function updateTargets(uid: string, input: Input, profile: Profile) {
  const changed = HEALTH_TARGET_KEYS.filter((key) => input[key] !== undefined);
  if (!changed.length) return fail("Say which target to change, and to what.");
  const before = storedTargets(profile);
  const values = targetsSchemaFor(profile.sex as Sex).parse({
    ...before,
    ...Object.fromEntries(changed.map((key) => [key, input[key]])),
  }) as HealthTargets;
  await updateHealthSettingsCore(uid, { section: "targets", values });
  return ok({ ok: true, changed: Object.fromEntries(changed.map((key) => [key, { from: before[key], to: values[key] }])) });
}

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;
const mealLabel = (type: string) => MEAL_TYPE_LABELS[type as MealType].toLowerCase();

// The one health change that waits for the user.
async function deleteEntry(uid: string, input: Input): Promise<Change> {
  const type = z.enum(ENTRY_TYPES).parse(input.entryType);
  const id = cuidSchema().parse(input.id);
  const change = (title: string, detail: string, remove: () => Promise<unknown>): Change => ({
    title: `Delete ${title}`,
    detail,
    run: async () => {
      await remove();
      return ok({ ok: true, deleted: title });
    },
  });

  switch (type) {
    case "meal": {
      const rows = await db
        .select({ mealType: mealLogs.mealType, logDate: mealLogs.logDate, food: foodEntries.foodName })
        .from(mealLogs)
        .leftJoin(foodEntries, eq(foodEntries.mealLogId, mealLogs.id))
        .where(and(eq(mealLogs.id, id), eq(mealLogs.userId, uid)));
      if (!rows.length) throw gone("meal");
      const foods = rows.flatMap(({ food }) => (food ? [food] : []));
      return change(
        `${mealLabel(rows[0].mealType)} on ${formatIsoDate(rows[0].logDate)}`,
        `${count(foods.length, "food")}: ${foods.join(", ")}`,
        () => deleteMealLogCore(uid, id),
      );
    }
    case "food_entry": {
      const entry = await findEntry(uid, id);
      if (!entry) throw gone("entry");
      return change(
        `${entry.name} from ${mealLabel(entry.mealType)} on ${formatIsoDate(entry.logDate)}`,
        `${entry.quantity} ${entry.unit}, ${Math.round(entry.calories)} kcal`,
        () => deleteFoodEntryCore(uid, id),
      );
    }
    case "drink": {
      const [row] = await db
        .select()
        .from(waterLogs)
        .where(and(eq(waterLogs.id, id), eq(waterLogs.userId, uid)));
      if (!row) throw gone("drink");
      return change(`${row.amountMl} ml of water`, formatIsoDate(row.logDate), () => deleteWaterCore(uid, id));
    }
    case "activity": {
      const entry = await findActivity(uid, id);
      if (!entry) throw gone("activity");
      return change(
        `${ACTIVITY_TYPE_LABELS[entry.type as ActivityType].toLowerCase()} on ${formatIsoDate(entry.logDate)}`,
        [entry.steps ? `${entry.steps.toLocaleString("en-US")} steps` : "", entry.durationMin ? `${entry.durationMin} minutes` : ""]
          .filter(Boolean)
          .join(", "),
        () => deleteActivityCore(uid, id),
      );
    }
    case "weigh_in": {
      const [row] = await db
        .select()
        .from(bodyMetrics)
        .where(and(eq(bodyMetrics.id, id), eq(bodyMetrics.userId, uid)));
      if (!row) throw gone("weigh-in");
      const metric = openMetric(await userCipher(uid), row);
      return change(`weigh-in on ${formatIsoDate(metric.logDate)}`, `${metric.weightKg} kg and its measurements`, () =>
        deleteBodyMetricCore(uid, id),
      );
    }
  }
}

// The change a tool that waits for the user would make.
export async function healthChange(_name: string, rawInput: unknown, { uid }: ToolContext): Promise<Change> {
  await loadProfile(uid);
  return deleteEntry(uid, given(rawInput ?? {}) as Input);
}

export async function runHealthTool(name: string, rawInput: unknown, context: ToolContext): Promise<ToolResult> {
  const input = given(rawInput ?? {}) as Input;
  const { uid, today } = context;
  const profile = await loadProfile(uid);

  switch (name) {
    case "get_health_day":
      return ok(await readDay(context, input, profile));
    case "get_health_report":
      return ok(await readReport(context, input, profile));
    case "get_weight_history": {
      const to = pastDate(input.to, today);
      const from = input.from === undefined ? addDaysIso(to, -89) : isoDateSchema.parse(input.from);
      const { metrics } = await getBodyMetricsInRangeForUser(uid, from, to);
      const newest = metrics.toSorted((a, b) => b.logDate.localeCompare(a.logDate));
      return ok({ from, to, total: metrics.length, weighIns: newest.slice(0, MAX_WEIGH_INS).map(describeMetric) });
    }
    case "find_foods":
      return ok(await findFoods(uid, input));
    case "log_meal":
      return logMeal(context, input, profile);
    case "update_food_entry":
      return updateEntry(uid, input);
    case "repeat_meals":
      return repeatMeals(context, input);
    case "save_water":
      return saveWater(context, input, profile);
    case "save_activity":
      return saveActivity(context, input);
    case "log_weight":
      return logWeight(context, input);
    case "save_custom_food":
      return saveFood(uid, input);
    case "update_health_targets":
      return updateTargets(uid, input, profile);
    case "delete_health_entry":
      return (await deleteEntry(uid, input)).run();
    default:
      return fail(`Unknown tool: ${name}`);
  }
}

// What the model is given when the health tracker is open (lib/ai/context.ts):
// how to work in it, and the targets. Nothing that was logged.
export async function healthSnapshot(uid: string): Promise<string> {
  const profile = await getHealthProfileForUser(uid);
  if (!profile?.onboardingCompletedAt) return `HEALTH TRACKER\n${SETUP_NEEDED}`;
  return `HEALTH TRACKER
Daily targets: ${JSON.stringify(storedTargets(profile))}
- Foods: call find_foods first and use its foodItemId. "piece" means the food's own serving. If several foods match, take the plainest and say which you used.
- Never estimate calories or nutrients. For a food that is not found, ask the user for the calories.
- If the amount eaten is missing, use 1 piece when the food has one; otherwise ask.
- Get entry ids from get_health_day before editing or deleting. Do not add up totals yourself: the results hold them.`;
}
