// Shared value sets for the health module. Both the Drizzle schema
// (lib/db/health-schema.ts — DB CHECK constraints) and the UI/Zod layers read
// these arrays, so a value and its label are declared exactly once.
//
// Adding a value to any array that backs a CHECK constraint (everything except
// FOOD_CATEGORY_VALUES) needs a new Drizzle migration: run `npm run db:generate`
// and apply it, otherwise inserts with the new value are rejected by Postgres.
//
// Icons are deliberately not defined here; they live in the UI metric registry.

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export const SEX_VALUES = ["male", "female", "other"] as const;
export type Sex = (typeof SEX_VALUES)[number];
export const SEX_LABELS: Record<Sex, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
};

export const HEALTH_GOAL_VALUES = ["lose", "maintain", "gain"] as const;
export type HealthGoal = (typeof HEALTH_GOAL_VALUES)[number];
export const HEALTH_GOAL_LABELS: Record<HealthGoal, string> = {
  lose: "Lose weight",
  maintain: "Maintain weight",
  gain: "Gain weight",
};

export const ACTIVITY_LEVEL_VALUES = [
  "sedentary",
  "light",
  "moderate",
  "active",
  "very_active",
] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVEL_VALUES)[number];
export const ACTIVITY_LEVEL_LABELS: Record<ActivityLevel, string> = {
  sedentary: "Sedentary",
  light: "Lightly active",
  moderate: "Moderately active",
  active: "Active",
  very_active: "Very active",
};

// One-line explanations for the onboarding/settings activity cards.
export const ACTIVITY_LEVEL_DESCRIPTIONS: Record<ActivityLevel, string> = {
  sedentary: "Desk job, little or no exercise.",
  light: "Light exercise or walking 1–3 days a week.",
  moderate: "Moderate exercise 3–5 days a week.",
  active: "Hard exercise 6–7 days a week.",
  very_active: "Physical job or training twice a day.",
};

// TDEE = BMR × factor (spec 3 §3).
export const ACTIVITY_LEVEL_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

// Weekly rates offered for the lose/gain goals, in kg per week.
export const WEEKLY_RATE_VALUES = [0.25, 0.5, 0.75, 1] as const;

// Validation bounds and safety thresholds shared by Zod schemas, UI copy and
// tests, so the three always agree. Spec 10 extends this object.
export const HEALTH_LIMITS = {
  ageYears: { min: 13, max: 120 },
  heightCm: { min: 100, max: 250 },
  weightKg: { min: 20, max: 400 },
  targetWeightKg: { min: 30, max: 300 },
  bodyFatPct: { min: 1, max: 70 },
  circumferenceCm: { min: 30, max: 250 },
  notesMaxLength: 500,
  // Calorie target never goes below this per sex (manual or calculated).
  calorieFloor: { male: 1500, female: 1200, other: 1200 } satisfies Record<Sex, number>,
  // |goal delta| and target − TDEE never exceed this.
  maxCalorieDelta: 1000,
  // Calorie targets above this are shown with a warning.
  calorieDisplayCap: 6000,
  // Upper bounds for manual target overrides.
  maxTargets: {
    calorieTarget: 10000,
    proteinTargetG: 1000,
    carbTargetG: 2000,
    fatTargetG: 1000,
    fiberTargetG: 300,
    sugarLimitG: 1000,
    waterTargetMl: 10000,
    stepTarget: 100000,
  },
  water: { mlPerKg: 35, minMl: 1500, maxMl: 5000 },
  steps: { default: 8000, lose: 10000 },
  // Weight change since the targets were calculated that prompts "Recalculate targets?".
  recalcThresholdKg: 2,
  // kcal per kg of body weight change.
  kcalPerKg: 7700,
  // Food catalog and imports (spec 4, spec 10 §3). Per-nutrient bounds live in
  // lib/health/nutrients.ts next to each nutrient's unit.
  food: {
    nameMaxLength: 120,
    brandMaxLength: 80,
    cuisineMaxLength: 40,
    servingLabelMaxLength: 40,
    sourceMaxLength: 200,
    aliasMaxLength: 80,
    maxAliases: 20,
    // Grams (or ml) in one piece.
    servingSize: { min: 0.1, max: 5000 },
    // Sugar ≤ carbs and saturated + trans ≤ fat, with this much rounding slack.
    epsilonG: 0.5,
    // One logged quantity, in grams or ml after converting pieces.
    quantity: { min: 0.1, max: 5000 },
    importMaxRows: 5000,
    importMaxBytesApp: 2 * 1024 * 1024,
    importMaxBytesScript: 5 * 1024 * 1024,
  },
} as const;

// Imperial is reserved for a later spec.
export const UNIT_SYSTEM_VALUES = ["metric"] as const;
export type UnitSystem = (typeof UNIT_SYSTEM_VALUES)[number];
export const UNIT_SYSTEM_LABELS: Record<UnitSystem, string> = {
  metric: "Metric (kg, cm, ml)",
};

// Column defaults for HealthProfile. Consumers fall back to these when a
// profile (or a nullable target) is missing.
export const HEALTH_PROFILE_DEFAULTS = {
  sex: "male",
  activityLevel: "moderate",
  goal: "maintain",
  weeklyRateKg: 0.5,
  waterTargetMl: 3000,
  stepTarget: 8000,
  unitSystem: "metric",
} as const satisfies {
  sex: Sex;
  activityLevel: ActivityLevel;
  goal: HealthGoal;
  weeklyRateKg: number;
  waterTargetMl: number;
  stepTarget: number;
  unitSystem: UnitSystem;
};

// ---------------------------------------------------------------------------
// Nutrition
// ---------------------------------------------------------------------------

export const MEAL_TYPE_VALUES = ["breakfast", "lunch", "dinner", "snack"] as const;
export type MealType = (typeof MEAL_TYPE_VALUES)[number];
export const MEAL_TYPE_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

// Catalog nutrition is stored per 100 of the base unit.
export const FOOD_BASE_UNIT_VALUES = ["g", "ml"] as const;
export type FoodBaseUnit = (typeof FOOD_BASE_UNIT_VALUES)[number];
export const FOOD_BASE_UNIT_LABELS: Record<FoodBaseUnit, string> = {
  g: "grams",
  ml: "millilitres",
};

// Units a FoodEntry quantity may be logged in. "piece" needs the food's
// servingSizeG to convert to the base unit.
export const FOOD_ENTRY_UNIT_VALUES = ["g", "ml", "piece"] as const;
export type FoodEntryUnit = (typeof FOOD_ENTRY_UNIT_VALUES)[number];
export const FOOD_ENTRY_UNIT_LABELS: Record<FoodEntryUnit, string> = {
  g: "g",
  ml: "ml",
  piece: "piece",
};

// Not backed by a Postgres enum or CHECK: category is plain text validated by
// Zod, so importing a file with a new category never needs a migration.
export const FOOD_CATEGORY_VALUES = [
  "grain",
  "dal_legume",
  "vegetable",
  "fruit",
  "dairy",
  "egg",
  "meat",
  "seafood",
  "snack",
  "sweet",
  "beverage",
  "fast_food",
  "other",
] as const;
export type FoodCategory = (typeof FOOD_CATEGORY_VALUES)[number];
export const FOOD_CATEGORY_LABELS: Record<FoodCategory, string> = {
  grain: "Grains & breads",
  dal_legume: "Dals & legumes",
  vegetable: "Vegetables",
  fruit: "Fruits",
  dairy: "Dairy",
  egg: "Eggs",
  meat: "Meat",
  seafood: "Seafood",
  snack: "Snacks",
  sweet: "Sweets",
  beverage: "Beverages",
  fast_food: "Fast food",
  other: "Other",
};

export const FOOD_IMPORT_FORMAT_VALUES = ["csv", "json"] as const;
export type FoodImportFormat = (typeof FOOD_IMPORT_FORMAT_VALUES)[number];

export const FOOD_IMPORT_STATUS_VALUES = ["completed", "failed"] as const;
export type FoodImportStatus = (typeof FOOD_IMPORT_STATUS_VALUES)[number];

// ---------------------------------------------------------------------------
// Activity
// ---------------------------------------------------------------------------

export const ACTIVITY_TYPE_VALUES = [
  "walking",
  "jogging",
  "running",
  "cycling",
  "gym",
  "yoga",
  "swimming",
  "other",
] as const;
export type ActivityType = (typeof ACTIVITY_TYPE_VALUES)[number];
export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  walking: "Walking",
  jogging: "Jogging",
  running: "Running",
  cycling: "Cycling",
  gym: "Gym",
  yoga: "Yoga",
  swimming: "Swimming",
  other: "Other",
};

export const INTENSITY_VALUES = ["low", "moderate", "high"] as const;
export type Intensity = (typeof INTENSITY_VALUES)[number];
export const INTENSITY_LABELS: Record<Intensity, string> = {
  low: "Low",
  moderate: "Moderate",
  high: "High",
};

// ---------------------------------------------------------------------------
// Dashboard ranges
// ---------------------------------------------------------------------------

export const HEALTH_RANGE_VALUES = ["1d", "3d", "5d", "7d", "14d", "30d"] as const;
export type HealthRange = (typeof HEALTH_RANGE_VALUES)[number];
export const HEALTH_RANGE_LABELS: Record<HealthRange, string> = {
  "1d": "Today",
  "3d": "3 days",
  "5d": "5 days",
  "7d": "7 days",
  "14d": "14 days",
  "30d": "30 days",
};
export const HEALTH_RANGE_DAYS: Record<HealthRange, number> = {
  "1d": 1,
  "3d": 3,
  "5d": 5,
  "7d": 7,
  "14d": 14,
  "30d": 30,
};
