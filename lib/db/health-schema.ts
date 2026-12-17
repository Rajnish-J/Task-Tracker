import { createId } from "@paralleldrive/cuid2";
import { type AnyColumn, relations, type SQL, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  unique,
  uniqueIndex,
} from "drizzle-orm/pg-core";

// Relative imports (not "@/"): drizzle-kit loads this file without the
// tsconfig path aliases.
import {
  ACTIVITY_LEVEL_VALUES,
  ACTIVITY_TYPE_VALUES,
  FOOD_BASE_UNIT_VALUES,
  FOOD_ENTRY_UNIT_VALUES,
  FOOD_IMPORT_STATUS_VALUES,
  HEALTH_GOAL_VALUES,
  HEALTH_PROFILE_DEFAULTS,
  INTENSITY_VALUES,
  MEAL_TYPE_VALUES,
  SEX_VALUES,
  UNIT_SYSTEM_VALUES,
  type FoodServing,
} from "../health/constants";
import { user } from "./schema";

// ---------------------------------------------------------------------------
// Health module. Personal-only: every row is owned by exactly one user and,
// unlike projects/sections, is never team-owned.
//
// Cascade behaviour:
//   user deleted       -> HealthProfile, MealLog, FoodEntry, WaterLog,
//                         ActivityLog, BodyMetric, FoodImportBatch and the
//                         user's custom FoodItems are deleted (ON DELETE CASCADE).
//                         Global FoodItems (ownerUserId NULL) are never touched.
//   MealLog deleted    -> its FoodEntries are deleted.
//   FoodItem deleted   -> FoodEntry.foodItemId becomes NULL; the entry keeps its
//                         name/nutrient snapshot so history never changes.
//
// HealthProfile is one row per user (unique userId). Create it idempotently:
//   INSERT ... ON CONFLICT ("userId") DO NOTHING
// so concurrent onboarding submits cannot create two profiles. Never take
// userId from the client; load it with getCurrentUserId().
//
// Enum-like columns are text guarded by CHECK constraints built from
// lib/health/constants.ts. Adding a value there needs a new migration.
// FoodItem.category is intentionally unchecked (validated by Zod only) so
// imports with new categories don't need one.
//
// Dates (logDate, dateOfBirth) are calendar days in the user's local time,
// carried as "YYYY-MM-DD" strings so no timezone conversion ever shifts them.
//
// Importing `user` from ./schema forms an import cycle (schema.ts re-exports
// this file). That is safe only while `user` is read lazily — inside
// `.references(() => ...)` and relation callbacks. Do not use `user` at module
// top level here; user-side relations live in schema.ts (userRelations).
// ---------------------------------------------------------------------------

// `"col" in ('a', 'b')` for a CHECK constraint. Values are compile-time
// constants, so inlining them as literals is safe (DDL cannot take parameters).
function inValues(column: AnyColumn, values: readonly string[]): SQL {
  const list = values.map((value) => `'${value.replace(/'/g, "''")}'`).join(", ");
  return sql`${column} in (${sql.raw(list)})`;
}

// `"col" is null or <condition>`, for optional bounded columns.
function nullOr(column: AnyColumn, condition: SQL): SQL {
  return sql`(${column} is null or ${condition})`;
}

const timestamps = () => ({
  createdAt: timestamp("createdAt", { mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updatedAt", { mode: "date" })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

const id = () =>
  text("id")
    .primaryKey()
    .$defaultFn(() => createId());

const ownerUserId = () =>
  text("userId")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" });

// Micronutrients shared by the catalog (per 100 base units) and the FoodEntry
// snapshot (for the logged quantity).
const micronutrientColumns = () => ({
  sodiumMg: real("sodiumMg").notNull().default(0),
  potassiumMg: real("potassiumMg").notNull().default(0),
  calciumMg: real("calciumMg").notNull().default(0),
  ironMg: real("ironMg").notNull().default(0),
  magnesiumMg: real("magnesiumMg").notNull().default(0),
  zincMg: real("zincMg").notNull().default(0),
  vitaminAMcg: real("vitaminAMcg").notNull().default(0),
  vitaminCMg: real("vitaminCMg").notNull().default(0),
  vitaminDMcg: real("vitaminDMcg").notNull().default(0),
  vitaminB12Mcg: real("vitaminB12Mcg").notNull().default(0),
  folateMcg: real("folateMcg").notNull().default(0),
});

// `a >= 0 and b >= 0 and ...` across every nutrient column of a table.
function allNonNegative(columns: AnyColumn[]): SQL {
  return sql.join(
    columns.map((column) => sql`${column} >= 0`),
    sql` and `,
  );
}

// ---------------------------------------------------------------------------
// HealthProfile — body stats, goal and targets. One per user.
// ---------------------------------------------------------------------------

export const healthProfiles = pgTable(
  "HealthProfile",
  {
    id: id(),
    userId: ownerUserId(),
    // Null while onboarding is in progress.
    dateOfBirth: date("dateOfBirth", { mode: "string" }),
    dateOfBirthEnc: text("dateOfBirthEnc"),
    sex: text("sex").notNull().default(HEALTH_PROFILE_DEFAULTS.sex),
    heightCm: real("heightCm").notNull(),
    heightCmEnc: text("heightCmEnc"),
    currentWeightKg: real("currentWeightKg"),
    currentWeightKgEnc: text("currentWeightKgEnc"),
    targetWeightKg: real("targetWeightKg"),
    targetWeightKgEnc: text("targetWeightKgEnc"),
    activityLevel: text("activityLevel")
      .notNull()
      .default(HEALTH_PROFILE_DEFAULTS.activityLevel),
    goal: text("goal").notNull().default(HEALTH_PROFILE_DEFAULTS.goal),
    weeklyRateKg: real("weeklyRateKg").notNull().default(HEALTH_PROFILE_DEFAULTS.weeklyRateKg),
    // Targets stay null until the calculation (spec 3) runs; consumers must
    // fall back to defaults or a "not set" state.
    calorieTarget: integer("calorieTarget"),
    proteinTargetG: integer("proteinTargetG"),
    carbTargetG: integer("carbTargetG"),
    fatTargetG: integer("fatTargetG"),
    fiberTargetG: integer("fiberTargetG"),
    sugarLimitG: integer("sugarLimitG"),
    waterTargetMl: integer("waterTargetMl")
      .notNull()
      .default(HEALTH_PROFILE_DEFAULTS.waterTargetMl),
    stepTarget: integer("stepTarget").notNull().default(HEALTH_PROFILE_DEFAULTS.stepTarget),
    // The weight the targets were last calculated from, and when (migration
    // 0006). A weigh-in ≥ HEALTH_LIMITS.recalcThresholdKg away from it shows a
    // "Recalculate targets?" hint; targets are never rewritten silently.
    targetsWeightKg: real("targetsWeightKg"),
    targetsCalculatedAt: timestamp("targetsCalculatedAt", { mode: "date" }),
    unitSystem: text("unitSystem").notNull().default(HEALTH_PROFILE_DEFAULTS.unitSystem),
    onboardingCompletedAt: timestamp("onboardingCompletedAt", { mode: "date" }),
    ...timestamps(),
  },
  (table) => [
    // The unique constraint's index also serves userId lookups.
    unique("HealthProfile_userId_key").on(table.userId),
    check("HealthProfile_sex_check", inValues(table.sex, SEX_VALUES)),
    check(
      "HealthProfile_activityLevel_check",
      inValues(table.activityLevel, ACTIVITY_LEVEL_VALUES),
    ),
    check("HealthProfile_goal_check", inValues(table.goal, HEALTH_GOAL_VALUES)),
    check("HealthProfile_unitSystem_check", inValues(table.unitSystem, UNIT_SYSTEM_VALUES)),
    check("HealthProfile_heightCm_check", sql`${table.heightCm} between 50 and 300`),
    check(
      "HealthProfile_currentWeightKg_check",
      nullOr(table.currentWeightKg, sql`${table.currentWeightKg} between 20 and 400`),
    ),
    check(
      "HealthProfile_targetWeightKg_check",
      nullOr(table.targetWeightKg, sql`${table.targetWeightKg} between 20 and 400`),
    ),
    check("HealthProfile_weeklyRateKg_check", sql`${table.weeklyRateKg} >= 0`),
    check(
      "HealthProfile_targets_check",
      sql`${nullOr(table.calorieTarget, sql`${table.calorieTarget} > 0`)}
        and ${nullOr(table.proteinTargetG, sql`${table.proteinTargetG} > 0`)}
        and ${nullOr(table.carbTargetG, sql`${table.carbTargetG} > 0`)}
        and ${nullOr(table.fatTargetG, sql`${table.fatTargetG} > 0`)}
        and ${nullOr(table.fiberTargetG, sql`${table.fiberTargetG} > 0`)}
        and ${nullOr(table.sugarLimitG, sql`${table.sugarLimitG} > 0`)}
        and ${table.waterTargetMl} > 0
        and ${table.stepTarget} > 0`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// FoodItem — nutrition catalog, values per 100 g (solids) or 100 ml (liquids).
// ownerUserId NULL = global catalog row; set = that user's custom food.
// ---------------------------------------------------------------------------

export const foodItems = pgTable(
  "FoodItem",
  {
    id: id(),
    name: text("name").notNull(),
    // normalizeFoodName(name) from lib/health/food-text.ts.
    nameNormalized: text("nameNormalized").notNull(),
    brand: text("brand"),
    category: text("category").notNull().default("other"), // FoodCategory (Zod only)
    cuisine: text("cuisine").notNull().default("indian"),
    baseUnit: text("baseUnit").notNull().default("g"), // FoodBaseUnit
    servingLabel: text("servingLabel"), // e.g. "1 roti"
    // Grams (or ml) in one piece. Required to log the food in pieces.
    servingSizeG: real("servingSizeG"),
    calories: real("calories").notNull().default(0),
    proteinG: real("proteinG").notNull().default(0),
    carbsG: real("carbsG").notNull().default(0),
    sugarG: real("sugarG").notNull().default(0),
    fatG: real("fatG").notNull().default(0),
    saturatedFatG: real("saturatedFatG").notNull().default(0),
    transFatG: real("transFatG").notNull().default(0),
    fiberG: real("fiberG").notNull().default(0),
    ...micronutrientColumns(),
    source: text("source"),
    sourceRef: text("sourceRef"),
    isVerified: boolean("isVerified").notNull().default(false),
    ownerUserId: text("ownerUserId").references(() => user.id, { onDelete: "cascade" }),
    // buildFoodSearchText(name, brand, aliases) from lib/health/food-text.ts.
    searchText: text("searchText").notNull(),
    // Migration 0009. Other names for the food (also folded into searchText).
    aliases: text("aliases").array(),
    diet: text("diet"), // FoodDiet (Zod only), null when unknown
    // Named portions [{ label, amountG }]; the first mirrors servingLabel/servingSizeG.
    servings: jsonb("servings").$type<FoodServing[]>(),
    // NutrientKeys the source gave a value for. NULL = every nutrient is real
    // data (rows from before 0009); the UI hides the rest instead of showing 0.
    providedNutrients: text("providedNutrients").array(),
    // Set when someone corrects the row in the app. Imports never overwrite
    // an edited row, so re-running a seed keeps the correction.
    editedAt: timestamp("editedAt", { mode: "date" }),
    editedByUserId: text("editedByUserId").references(() => user.id, { onDelete: "set null" }),
    ...timestamps(),
  },
  (table) => [
    index("FoodItem_nameNormalized_idx").on(table.nameNormalized),
    index("FoodItem_ownerUserId_idx").on(table.ownerUserId),
    index("FoodItem_category_idx").on(table.category),
    // Needs the pg_trgm extension (created at the top of the migration).
    index("FoodItem_searchText_trgm_idx").using("gin", table.searchText.op("gin_trgm_ops")),
    // Global catalog dedupe. Custom foods are excluded, so a global food and
    // any number of users' custom foods may share a name.
    uniqueIndex("FoodItem_global_nameNormalized_brand_key")
      .on(table.nameNormalized, sql`coalesce(${table.brand}, '')`)
      .where(sql`${table.ownerUserId} is null`),
    // Custom-food dedupe per owner (migration 0007): imports with --user upsert
    // on it, and the custom-food form reports a clash instead of a duplicate.
    uniqueIndex("FoodItem_owner_nameNormalized_brand_key")
      .on(table.ownerUserId, table.nameNormalized, sql`coalesce(${table.brand}, '')`)
      .where(sql`${table.ownerUserId} is not null`),
    check("FoodItem_baseUnit_check", inValues(table.baseUnit, FOOD_BASE_UNIT_VALUES)),
    check(
      "FoodItem_servingSizeG_check",
      nullOr(table.servingSizeG, sql`${table.servingSizeG} > 0`),
    ),
    check(
      "FoodItem_nutrients_nonnegative_check",
      allNonNegative([
        table.calories,
        table.proteinG,
        table.carbsG,
        table.sugarG,
        table.fatG,
        table.saturatedFatG,
        table.transFatG,
        table.fiberG,
        table.sodiumMg,
        table.potassiumMg,
        table.calciumMg,
        table.ironMg,
        table.magnesiumMg,
        table.zincMg,
        table.vitaminAMcg,
        table.vitaminCMg,
        table.vitaminDMcg,
        table.vitaminB12Mcg,
        table.folateMcg,
      ]),
    ),
  ],
);

// One row-level problem recorded by an import (spec 4 owns the producer).
export type FoodImportError = {
  row: number;
  field?: string;
  message: string;
};

export const foodImportBatches = pgTable(
  "FoodImportBatch",
  {
    id: id(),
    // Who ran the import. Null for a CLI import with no --user (migration
    // 0007), so a global-catalog run still leaves its audit row.
    userId: text("userId").references(() => user.id, { onDelete: "cascade" }),
    fileName: text("fileName").notNull(),
    format: text("format").notNull(), // FoodImportFormat
    totalRows: integer("totalRows").notNull().default(0),
    insertedRows: integer("insertedRows").notNull().default(0),
    updatedRows: integer("updatedRows").notNull().default(0),
    skippedRows: integer("skippedRows").notNull().default(0),
    errorRows: integer("errorRows").notNull().default(0),
    status: text("status").notNull(), // FoodImportStatus
    errors: jsonb("errors").notNull().default([]).$type<FoodImportError[]>(),
    createdAt: timestamp("createdAt", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("FoodImportBatch_userId_createdAt_idx").on(table.userId, table.createdAt),
    check("FoodImportBatch_status_check", inValues(table.status, FOOD_IMPORT_STATUS_VALUES)),
    check(
      "FoodImportBatch_counts_nonnegative_check",
      allNonNegative([
        table.totalRows,
        table.insertedRows,
        table.updatedRows,
        table.skippedRows,
        table.errorRows,
      ]),
    ),
  ],
);

// ---------------------------------------------------------------------------
// MealLog + FoodEntry. A FoodEntry snapshots the food's name and nutrients for
// the logged quantity at insert time, so dashboard totals come from FoodEntry
// alone and survive edits/deletes of the catalog row. Insert entries in the
// same transaction as their meal log. The same food may appear twice in one
// meal, so there is no uniqueness on (mealLogId, foodItemId).
// ---------------------------------------------------------------------------

export const mealLogs = pgTable(
  "MealLog",
  {
    id: id(),
    userId: ownerUserId(),
    logDate: date("logDate", { mode: "string" }).notNull(),
    mealType: text("mealType").notNull(), // MealType
    notes: text("notes"),
    notesEnc: text("notesEnc"),
    // When the meal was eaten (spec 11 HT-FIX-01). Null on meals logged before
    // the column existed: read it as `loggedAt ?? createdAt`.
    loggedAt: timestamp("loggedAt", { mode: "date" }),
    ...timestamps(),
  },
  (table) => [
    index("MealLog_userId_logDate_idx").on(table.userId, table.logDate),
    check("MealLog_mealType_check", inValues(table.mealType, MEAL_TYPE_VALUES)),
  ],
);

export const foodEntries = pgTable(
  "FoodEntry",
  {
    id: id(),
    userId: ownerUserId(),
    mealLogId: text("mealLogId")
      .notNull()
      .references(() => mealLogs.id, { onDelete: "cascade" }),
    foodItemId: text("foodItemId").references(() => foodItems.id, { onDelete: "set null" }),
    foodName: text("foodName").notNull(),
    brand: text("brand"),
    quantity: real("quantity").notNull(),
    unit: text("unit").notNull(), // FoodEntryUnit
    // Grams or ml after conversion; "piece" = quantity * servingSizeG.
    quantityInBase: real("quantityInBase").notNull(),
    calories: real("calories").notNull(),
    proteinG: real("proteinG").notNull().default(0),
    carbsG: real("carbsG").notNull().default(0),
    sugarG: real("sugarG").notNull().default(0),
    fatG: real("fatG").notNull().default(0),
    saturatedFatG: real("saturatedFatG").notNull().default(0),
    transFatG: real("transFatG").notNull().default(0),
    fiberG: real("fiberG").notNull().default(0),
    ...micronutrientColumns(),
    createdAt: timestamp("createdAt", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("FoodEntry_mealLogId_idx").on(table.mealLogId),
    index("FoodEntry_userId_createdAt_idx").on(table.userId, table.createdAt),
    index("FoodEntry_foodItemId_idx").on(table.foodItemId),
    check("FoodEntry_unit_check", inValues(table.unit, FOOD_ENTRY_UNIT_VALUES)),
    check("FoodEntry_quantity_check", sql`${table.quantity} > 0`),
    check("FoodEntry_quantityInBase_check", sql`${table.quantityInBase} > 0`),
    check(
      "FoodEntry_nutrients_nonnegative_check",
      allNonNegative([
        table.calories,
        table.proteinG,
        table.carbsG,
        table.sugarG,
        table.fatG,
        table.saturatedFatG,
        table.transFatG,
        table.fiberG,
        table.sodiumMg,
        table.potassiumMg,
        table.calciumMg,
        table.ironMg,
        table.magnesiumMg,
        table.zincMg,
        table.vitaminAMcg,
        table.vitaminCMg,
        table.vitaminDMcg,
        table.vitaminB12Mcg,
        table.folateMcg,
      ]),
    ),
  ],
);

// ---------------------------------------------------------------------------
// Water, activity and body metrics. All keyed by (userId, logDate) so range
// aggregation is a BETWEEN on an index.
// ---------------------------------------------------------------------------

// One hydration event per row: 15 quick-adds of 250 ml are 15 rows.
export const waterLogs = pgTable(
  "WaterLog",
  {
    id: id(),
    userId: ownerUserId(),
    logDate: date("logDate", { mode: "string" }).notNull(),
    amountMl: integer("amountMl").notNull(),
    loggedAt: timestamp("loggedAt", { mode: "date" }).notNull().defaultNow(),
    createdAt: timestamp("createdAt", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("WaterLog_userId_logDate_idx").on(table.userId, table.logDate),
    check("WaterLog_amountMl_check", sql`${table.amountMl} between 1 and 5000`),
  ],
);

// Steps-only rows (steps set, durationMin null) and timed workouts share this
// table. The bounds match HEALTH_LIMITS.activity (migration 0008); speed and
// cadence rules need several fields and live in lib/health/activity.ts.
//
// caloriesBurnedManual: false means caloriesBurned is the server's MET
// estimate (or null when there is nothing to estimate from) and is recomputed
// when the entry changes; true means the user typed it and it is kept as is.
export const activityLogs = pgTable(
  "ActivityLog",
  {
    id: id(),
    userId: ownerUserId(),
    logDate: date("logDate", { mode: "string" }).notNull(),
    type: text("type").notNull(), // ActivityType
    steps: integer("steps"),
    durationMin: integer("durationMin"),
    distanceKm: real("distanceKm"),
    intensity: text("intensity").notNull().default("moderate"), // Intensity
    caloriesBurned: integer("caloriesBurned"),
    caloriesBurnedManual: boolean("caloriesBurnedManual").notNull().default(false),
    notes: text("notes"),
    notesEnc: text("notesEnc"),
    // When it was done. Null on entries logged before the column existed.
    loggedAt: timestamp("loggedAt", { mode: "date" }),
    ...timestamps(),
  },
  (table) => [
    index("ActivityLog_userId_logDate_idx").on(table.userId, table.logDate),
    check("ActivityLog_type_check", inValues(table.type, ACTIVITY_TYPE_VALUES)),
    check("ActivityLog_intensity_check", inValues(table.intensity, INTENSITY_VALUES)),
    check(
      "ActivityLog_values_range_check",
      sql`${nullOr(table.steps, sql`${table.steps} between 0 and 100000`)}
        and ${nullOr(table.durationMin, sql`${table.durationMin} between 1 and 1440`)}
        and ${nullOr(table.distanceKm, sql`${table.distanceKm} between 0 and 500`)}
        and ${nullOr(table.caloriesBurned, sql`${table.caloriesBurned} between 0 and 10000`)}`,
    ),
    check("ActivityLog_steps_or_duration_check", sql`${table.steps} is not null or ${table.durationMin} is not null`),
  ],
);

// One row per user per day: a second weigh-in on the same day upserts with
// ON CONFLICT ("userId", "logDate") DO UPDATE. The only per-day unique table.
export const bodyMetrics = pgTable(
  "BodyMetric",
  {
    id: id(),
    userId: ownerUserId(),
    logDate: date("logDate", { mode: "string" }).notNull(),
    weightKg: real("weightKg").notNull(),
    weightKgEnc: text("weightKgEnc"),
    bodyFatPct: real("bodyFatPct"),
    bodyFatPctEnc: text("bodyFatPctEnc"),
    waistCm: real("waistCm"),
    waistCmEnc: text("waistCmEnc"),
    chestCm: real("chestCm"),
    chestCmEnc: text("chestCmEnc"),
    hipCm: real("hipCm"),
    hipCmEnc: text("hipCmEnc"),
    notes: text("notes"),
    notesEnc: text("notesEnc"),
    // When the weigh-in was taken. Null on those saved before the column existed.
    loggedAt: timestamp("loggedAt", { mode: "date" }),
    createdAt: timestamp("createdAt", { mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    // The unique constraint's index also serves (userId, logDate) range reads.
    unique("BodyMetric_userId_logDate_key").on(table.userId, table.logDate),
    check("BodyMetric_weightKg_check", sql`${table.weightKg} between 20 and 400`),
    check(
      "BodyMetric_bodyFatPct_check",
      nullOr(table.bodyFatPct, sql`${table.bodyFatPct} between 0 and 100`),
    ),
    check(
      "BodyMetric_measurements_check",
      sql`${nullOr(table.waistCm, sql`${table.waistCm} > 0`)}
        and ${nullOr(table.chestCm, sql`${table.chestCm} > 0`)}
        and ${nullOr(table.hipCm, sql`${table.hipCm} > 0`)}`,
    ),
  ],
);

// ---------------------------------------------------------------------------
// Relations. The user -> health many-side lives in schema.ts (userRelations).
// ---------------------------------------------------------------------------

export const healthProfilesRelations = relations(healthProfiles, ({ one }) => ({
  user: one(user, {
    fields: [healthProfiles.userId],
    references: [user.id],
  }),
}));

export const foodItemsRelations = relations(foodItems, ({ one, many }) => ({
  owner: one(user, {
    fields: [foodItems.ownerUserId],
    references: [user.id],
  }),
  entries: many(foodEntries),
}));

export const foodImportBatchesRelations = relations(foodImportBatches, ({ one }) => ({
  user: one(user, {
    fields: [foodImportBatches.userId],
    references: [user.id],
  }),
}));

export const mealLogsRelations = relations(mealLogs, ({ one, many }) => ({
  user: one(user, {
    fields: [mealLogs.userId],
    references: [user.id],
  }),
  entries: many(foodEntries),
}));

export const foodEntriesRelations = relations(foodEntries, ({ one }) => ({
  user: one(user, {
    fields: [foodEntries.userId],
    references: [user.id],
  }),
  meal: one(mealLogs, {
    fields: [foodEntries.mealLogId],
    references: [mealLogs.id],
  }),
  foodItem: one(foodItems, {
    fields: [foodEntries.foodItemId],
    references: [foodItems.id],
  }),
}));

export const waterLogsRelations = relations(waterLogs, ({ one }) => ({
  user: one(user, {
    fields: [waterLogs.userId],
    references: [user.id],
  }),
}));

export const activityLogsRelations = relations(activityLogs, ({ one }) => ({
  user: one(user, {
    fields: [activityLogs.userId],
    references: [user.id],
  }),
}));

export const bodyMetricsRelations = relations(bodyMetrics, ({ one }) => ({
  user: one(user, {
    fields: [bodyMetrics.userId],
    references: [user.id],
  }),
}));

// ---------------------------------------------------------------------------
// Row types
// ---------------------------------------------------------------------------

export type HealthProfile = typeof healthProfiles.$inferSelect;
export type NewHealthProfile = typeof healthProfiles.$inferInsert;
export type FoodItem = typeof foodItems.$inferSelect;
export type NewFoodItem = typeof foodItems.$inferInsert;
export type FoodImportBatch = typeof foodImportBatches.$inferSelect;
export type NewFoodImportBatch = typeof foodImportBatches.$inferInsert;
export type MealLog = typeof mealLogs.$inferSelect;
export type NewMealLog = typeof mealLogs.$inferInsert;
export type FoodEntry = typeof foodEntries.$inferSelect;
export type NewFoodEntry = typeof foodEntries.$inferInsert;
export type WaterLog = typeof waterLogs.$inferSelect;
export type NewWaterLog = typeof waterLogs.$inferInsert;
export type ActivityLog = typeof activityLogs.$inferSelect;
export type NewActivityLog = typeof activityLogs.$inferInsert;
export type BodyMetric = typeof bodyMetrics.$inferSelect;
export type NewBodyMetric = typeof bodyMetrics.$inferInsert;
