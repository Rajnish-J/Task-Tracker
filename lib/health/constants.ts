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
  // A log date may be at most this many years back: older dates are almost
  // always a typo in the year, and nothing in the app reads that far back.
  logDateMaxYearsBack: 5,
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
    stepTarget: 50000,
  },
  // Lowest daily water and step targets anyone may set (spec 10 §3); the other
  // targets only need to be above 0 (the calorie target has its own floor).
  minTargets: { waterTargetMl: 500, stepTarget: 1000 } as Partial<Record<string, number>>,
  // mlPerKg/minMl/maxMl: the calculated water target (spec 3). The rest are
  // the hydration logging rules (spec 6 HT-WATER-01/04).
  water: {
    mlPerKg: 35,
    minMl: 1500,
    maxMl: 5000,
    // One logged drink (matches the WaterLog CHECK constraint).
    entryMl: { min: 1, max: 5000 },
    // A day above this is allowed but the UI warns.
    dailyWarnMl: 10000,
    // A write that would push a day past this is rejected.
    dailyMaxMl: 15000,
    // The same amount added again for the same day within this window is the
    // same tap, not a second drink.
    duplicateWindowMs: 1500,
    // Preset and save buttons stay disabled this long after a submit.
    submitCooldownMs: 1000,
    // The custom amount input moves in steps of this many ml.
    customStepMl: 50,
    // Seconds the "Undo" action stays on an add/delete toast.
    undoSeconds: 5,
  },
  steps: { default: 8000, lose: 10000 },
  // Activity logging (spec 7). The entry bounds match the ActivityLog CHECK
  // constraints (migration 0008).
  activity: {
    steps: { min: 0, max: 100_000 },
    durationMin: { min: 1, max: 1440 },
    distanceKm: { min: 0, max: 500 },
    caloriesBurned: { min: 0, max: 10_000 },
    notesMaxLength: 300,
    // Distance suggested from steps (about 80 cm a step).
    kmPerStep: 0.0008,
    // Walking pace used to turn steps into minutes for an opt-in burn estimate.
    stepsPerMin: 100,
    // Burn estimates use this weight when there is no weigh-in and no profile.
    fallbackWeightKg: 70,
    // Implied speed above these is rejected (km/h).
    maxSpeedKmh: { foot: 40, cycling: 80 },
    // Steps per minute: above `warn` is saved with a warning, above `max` rejected.
    cadence: { warn: 220, max: 300 },
    // A day above this many steps is flagged as suspicious in the UI.
    suspiciousDailySteps: 100_000,
    // Weekly active-minute goal on the workouts page.
    weeklyActiveMinGoal: 150,
    // Seconds the "Undo" action stays on a delete/merge toast.
    undoSeconds: 5,
  },
  // Weight change since the targets were calculated that prompts "Recalculate targets?".
  recalcThresholdKg: 2,
  // kcal per kg of body weight change.
  kcalPerKg: 7700,
  // Food catalog and imports (spec 4, spec 10 §3). Per-nutrient bounds live in
  // lib/health/nutrients.ts next to each nutrient's unit.
  food: {
    nameMaxLength: 160,
    brandMaxLength: 80,
    cuisineMaxLength: 40,
    servingLabelMaxLength: 40,
    sourceMaxLength: 200,
    aliasMaxLength: 80,
    maxAliases: 20,
    // Named portions per food ("1 idli (40 g)", "2 idlis (80 g)").
    maxServings: 8,
    // Grams (or ml) in one piece.
    servingSize: { min: 0.1, max: 5000 },
    // Sugar ≤ carbs and saturated + trans ≤ fat, with this much rounding slack.
    epsilonG: 0.5,
    // One logged quantity, in grams or ml after converting pieces.
    quantity: { min: 0.1, max: 5000 },
    importMaxRows: 6000,
    importMaxBytesApp: 2 * 1024 * 1024,
    importMaxBytesScript: 5 * 1024 * 1024,
  },
  // Meal logging (spec 5 HT-NUTRI-07).
  nutrition: {
    maxEntriesPerMeal: 50,
    notesMaxLength: 300,
    // A scaled entry above this many kcal is rejected as implausible.
    maxEntryCalories: 20000,
    // An identical meal submitted again within this window is not re-inserted.
    duplicateWindowMs: 10_000,
    // Seconds the "Undo" action stays on the toast after deleting an entry.
    undoSeconds: 5,
    kcalPerGram: { protein: 4, carbs: 4, fat: 9 },
    // Carbs as a share of calories when no carb target is set.
    carbPctRange: [45, 65] as const,
    // Sugar above this share of calories gets a warning.
    sugarPctWarn: 10,
    // Fiber fallback when no fiber target is set.
    fiberPer1000Kcal: 14,
    // "Repeat yesterday" (spec 9 HT-ADD-04): the most entries one repeat
    // copies, and how far back the source day may be.
    repeatMaxEntries: 50,
    repeatMaxDaysBack: 7,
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

// The order meals happen in a day, for grouping entries and per-meal splits.
export const MEAL_TYPE_ORDER: readonly MealType[] = ["breakfast", "lunch", "snack", "dinner"];

// The meal a new log most likely is, from the local hour (0–23): before 11
// breakfast, 11–16 lunch, 16–19 snack, from 19 dinner.
export function defaultMealType(hour: number): MealType {
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour < 19) return "snack";
  return "dinner";
}

// ---------------------------------------------------------------------------
// Micronutrients (spec 5 HT-NUTRI-05)
// ---------------------------------------------------------------------------
//
// Daily intake references from the US Dietary Reference Intakes (NIH Office of
// Dietary Supplements / National Academies): the RDA, or the AI where no RDA
// exists (sodium, potassium). `upperLimit` is set only where the limit applies
// to food as well as supplements: the sodium CDRR (2,300 mg) and the ULs for
// calcium, iron, zinc, vitamin C and vitamin D. Magnesium and folate ULs cover
// supplements only, and the vitamin A UL covers preformed retinol only, so
// they are left out.
//
// Out of scope: pregnancy, lactation and athlete adjustments. Ages under 14
// use the 14–18 band (the module starts at 13).

export const MICRO_AGE_BANDS = ["14-18", "19-30", "31-50", "51-70", "71+"] as const;
export type MicroAgeBand = (typeof MICRO_AGE_BANDS)[number];
export const DEFAULT_MICRO_AGE_BAND: MicroAgeBand = "19-30";

export function microAgeBand(ageYears: number | null): MicroAgeBand {
  if (ageYears === null || !Number.isFinite(ageYears)) return DEFAULT_MICRO_AGE_BAND;
  if (ageYears <= 18) return "14-18";
  if (ageYears <= 30) return "19-30";
  if (ageYears <= 50) return "31-50";
  if (ageYears <= 70) return "51-70";
  return "71+";
}

type BandValues = Record<MicroAgeBand, number>;
const all = (value: number): BandValues => ({
  "14-18": value,
  "19-30": value,
  "31-50": value,
  "51-70": value,
  "71+": value,
});

export type MicroNutrientKey =
  | "sodiumMg"
  | "potassiumMg"
  | "calciumMg"
  | "ironMg"
  | "magnesiumMg"
  | "zincMg"
  | "vitaminAMcg"
  | "vitaminCMg"
  | "vitaminDMcg"
  | "vitaminB12Mcg"
  | "folateMcg";

export type MicroNutrientInfo = {
  key: MicroNutrientKey;
  label: string;
  unit: "mg" | "mcg";
  rda: { male: BandValues; female: BandValues };
  upperLimit: BandValues | null;
  // Sodium: the reference is a ceiling to stay under, not a goal to reach.
  limitFirst?: boolean;
};

export const MICRO_NUTRIENTS: readonly MicroNutrientInfo[] = [
  {
    key: "sodiumMg",
    label: "Sodium",
    unit: "mg",
    rda: { male: all(1500), female: all(1500) },
    upperLimit: all(2300),
    limitFirst: true,
  },
  {
    key: "potassiumMg",
    label: "Potassium",
    unit: "mg",
    rda: {
      male: { ...all(3400), "14-18": 3000 },
      female: { ...all(2600), "14-18": 2300 },
    },
    upperLimit: null,
  },
  {
    key: "calciumMg",
    label: "Calcium",
    unit: "mg",
    rda: {
      male: { "14-18": 1300, "19-30": 1000, "31-50": 1000, "51-70": 1000, "71+": 1200 },
      female: { "14-18": 1300, "19-30": 1000, "31-50": 1000, "51-70": 1200, "71+": 1200 },
    },
    upperLimit: { "14-18": 3000, "19-30": 2500, "31-50": 2500, "51-70": 2000, "71+": 2000 },
  },
  {
    key: "ironMg",
    label: "Iron",
    unit: "mg",
    rda: {
      male: { ...all(8), "14-18": 11 },
      female: { "14-18": 15, "19-30": 18, "31-50": 18, "51-70": 8, "71+": 8 },
    },
    upperLimit: all(45),
  },
  {
    key: "magnesiumMg",
    label: "Magnesium",
    unit: "mg",
    rda: {
      male: { "14-18": 410, "19-30": 400, "31-50": 420, "51-70": 420, "71+": 420 },
      female: { "14-18": 360, "19-30": 310, "31-50": 320, "51-70": 320, "71+": 320 },
    },
    upperLimit: null,
  },
  {
    key: "zincMg",
    label: "Zinc",
    unit: "mg",
    rda: {
      male: all(11),
      female: { ...all(8), "14-18": 9 },
    },
    upperLimit: { ...all(40), "14-18": 34 },
  },
  {
    key: "vitaminAMcg",
    label: "Vitamin A",
    unit: "mcg",
    rda: { male: all(900), female: all(700) },
    upperLimit: null,
  },
  {
    key: "vitaminCMg",
    label: "Vitamin C",
    unit: "mg",
    rda: {
      male: { ...all(90), "14-18": 75 },
      female: { ...all(75), "14-18": 65 },
    },
    upperLimit: { ...all(2000), "14-18": 1800 },
  },
  {
    key: "vitaminDMcg",
    label: "Vitamin D",
    unit: "mcg",
    rda: { male: { ...all(15), "71+": 20 }, female: { ...all(15), "71+": 20 } },
    upperLimit: all(100),
  },
  {
    key: "vitaminB12Mcg",
    label: "Vitamin B12",
    unit: "mcg",
    rda: { male: all(2.4), female: all(2.4) },
    upperLimit: null,
  },
  {
    key: "folateMcg",
    label: "Folate",
    unit: "mcg",
    rda: { male: all(400), female: all(400) },
    upperLimit: null,
  },
];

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

// Veg / non-veg marker. Plain text validated by Zod, like category. Null when
// the source didn't say.
export const FOOD_DIET_VALUES = ["veg", "non_veg"] as const;
export type FoodDiet = (typeof FOOD_DIET_VALUES)[number];
export const FOOD_DIET_LABELS: Record<FoodDiet, string> = {
  veg: "Veg",
  non_veg: "Non-veg",
};

// A named portion of a food, in grams (or ml for liquids).
export type FoodServing = { label: string; amountG: number };

export const FOOD_IMPORT_FORMAT_VALUES = ["csv", "json"] as const;
export type FoodImportFormat = (typeof FOOD_IMPORT_FORMAT_VALUES)[number];

export const FOOD_IMPORT_STATUS_VALUES = ["completed", "failed"] as const;
export type FoodImportStatus = (typeof FOOD_IMPORT_STATUS_VALUES)[number];

// ---------------------------------------------------------------------------
// Hydration (spec 6)
// ---------------------------------------------------------------------------

// One-tap amounts on the dashboard card and the water page.
export const WATER_PRESETS_ML = [250, 500, 750, 1000] as const;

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

// Types that count steps. Every type can carry a duration; these can also be
// logged as steps alone.
export const STEP_ACTIVITY_TYPES = ["walking", "jogging", "running"] as const satisfies readonly ActivityType[];
export type StepActivityType = (typeof STEP_ACTIVITY_TYPES)[number];

export function isStepActivityType(type: string): type is StepActivityType {
  return (STEP_ACTIVITY_TYPES as readonly string[]).includes(type);
}

export function isActivityType(value: unknown): value is ActivityType {
  return typeof value === "string" && (ACTIVITY_TYPE_VALUES as readonly string[]).includes(value);
}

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
