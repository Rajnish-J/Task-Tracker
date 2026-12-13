import { stepTarget } from "./activity";
import { HEALTH_LIMITS, type MicroNutrientKey } from "./constants";
import { addDaysIso, eachDayIso } from "./dates";
import { NUTRIENT_KEYS, zeroNutrients, type Nutrients } from "./nutrients";
import {
  microCoverage,
  microReferencesForProfile,
  nutrientTarget,
  type DailyTarget,
  type MicroCoverage,
  type ProfileTargets,
} from "./nutrition";
import type { WeightPoint } from "./progress";
import type { ResolvedHealthRange } from "./range";
import { waterTarget } from "./water";

// Pure shaping for the health dashboard (spec 8 HT-DASH-02). lib/health/data.ts
// loads per-day sums with SQL (one grouped query per domain, covering the range
// and the window before it) and this turns them into everything the cards and
// charts show, so the numbers are computed one way and are easy to test.

// ---------------------------------------------------------------------------
// Inputs
// ---------------------------------------------------------------------------

// One row per day that has food, summed over every entry of every meal.
export type DashboardFoodDay = Nutrients & { date: string };
export type DashboardWaterDay = { date: string; waterMl: number };
// Steps count every entry; minutes, burn and count only workouts (entries
// with a duration), matching the steps and workouts pages.
export type DashboardActivityDay = {
  date: string;
  steps: number;
  activeMinutes: number;
  burned: number;
  workouts: number;
};

export type DashboardRows = {
  food: readonly DashboardFoodDay[];
  water: readonly DashboardWaterDay[];
  activity: readonly DashboardActivityDay[];
  // Weigh-ins dated inside the range, oldest first (one per day).
  weighIns: readonly WeightPoint[];
  // The last weigh-in before the range, the baseline for the change.
  weightBefore: WeightPoint | null;
};

export type DashboardProfile =
  | (ProfileTargets & {
      sex: string;
      dateOfBirth: string | null;
      targetWeightKg: number | null;
    })
  | null;

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

export const DASHBOARD_SUM_KEYS = [
  "calories",
  "carbs",
  "sugar",
  "protein",
  "fat",
  "fiber",
  "waterMl",
  "steps",
  "activeMinutes",
  "burned",
  "workouts",
] as const;
export type DashboardSumKey = (typeof DASHBOARD_SUM_KEYS)[number];
export type DashboardSums = Record<DashboardSumKey, number>;

export type DashboardDay = DashboardSums & { date: string; weightKg: number | null };

export type DashboardTargets = {
  calories: DailyTarget | null;
  carbs: DailyTarget | null;
  sugar: DailyTarget | null;
  protein: DailyTarget | null;
  fat: DailyTarget | null;
  fiber: DailyTarget | null;
  water: DailyTarget;
  steps: DailyTarget;
  weeklyActiveMinutes: number;
  weightKg: number | null;
};

export type HealthDashboardData = {
  range: ResolvedHealthRange;
  // One row per day of the range, oldest first, zero-filled.
  days: DashboardDay[];
  // Sums over the range, and per day (sum ÷ days in the range).
  totals: DashboardSums;
  averages: DashboardSums;
  // Sums over the same-length window just before the range.
  previousTotals: DashboardSums;
  // The newest weigh-in on or before the last day of the range.
  latestWeight: WeightPoint | null;
  // Latest weigh-in in the range minus the baseline (the last weigh-in before
  // the range, else the range's first); null without two points to compare.
  weightChangeKg: number | null;
  // Coverage of the daily average against each reference intake.
  micros: MicroCoverage;
  // Workout minutes in the 7 days ending today, for the weekly goal.
  weekActiveMinutes: number;
  targets: DashboardTargets;
  // True when anything (food, water, activity or a weigh-in) is logged in
  // the range.
  hasLogs: boolean;
};

const MICRO_KEYS = [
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
] as const satisfies readonly MicroNutrientKey[];

export function zeroSums(): DashboardSums {
  return Object.fromEntries(DASHBOARD_SUM_KEYS.map((key) => [key, 0])) as DashboardSums;
}

function sumDays(days: readonly DashboardSums[]): DashboardSums {
  const out = zeroSums();
  for (const day of days) for (const key of DASHBOARD_SUM_KEYS) out[key] += day[key];
  return out;
}

// The first day the loader must cover: the previous window, and at least the
// 7 days the weekly workout goal looks at.
export function dashboardLoadFrom(range: ResolvedHealthRange): string {
  const weekFrom = addDaysIso(range.to, -6);
  return range.previous.from < weekFrom ? range.previous.from : weekFrom;
}

export function buildDashboardData(
  rows: DashboardRows,
  range: ResolvedHealthRange,
  profile: DashboardProfile,
): HealthDashboardData {
  const food = new Map(rows.food.map((row) => [row.date, row]));
  const water = new Map(rows.water.map((row) => [row.date, row.waterMl]));
  const activity = new Map(rows.activity.map((row) => [row.date, row]));
  const weights = new Map(rows.weighIns.map((point) => [point.date, point.weightKg]));

  const dayOf = (date: string): DashboardDay => {
    const f = food.get(date);
    const a = activity.get(date);
    return {
      date,
      calories: f?.calories ?? 0,
      carbs: f?.carbsG ?? 0,
      sugar: f?.sugarG ?? 0,
      protein: f?.proteinG ?? 0,
      fat: f?.fatG ?? 0,
      fiber: f?.fiberG ?? 0,
      waterMl: water.get(date) ?? 0,
      steps: a?.steps ?? 0,
      activeMinutes: a?.activeMinutes ?? 0,
      burned: a?.burned ?? 0,
      workouts: a?.workouts ?? 0,
      weightKg: weights.get(date) ?? null,
    };
  };

  const days = eachDayIso(range.from, range.to).map(dayOf);
  const previousDays = eachDayIso(range.previous.from, range.previous.to).map(dayOf);
  const totals = sumDays(days);
  const averages = zeroSums();
  for (const key of DASHBOARD_SUM_KEYS) averages[key] = totals[key] / range.days;

  // Micronutrients: range totals of each column, compared as a daily average.
  const nutrientTotals = zeroNutrients();
  for (const row of rows.food) {
    if (row.date < range.from || row.date > range.to) continue;
    for (const key of NUTRIENT_KEYS) nutrientTotals[key] += row[key];
  }
  const microTotals = Object.fromEntries(MICRO_KEYS.map((key) => [key, nutrientTotals[key]]));
  const micros = microCoverage(microTotals, range.days, microReferencesForProfile(profile, range.to));

  const latestInRange = rows.weighIns.at(-1) ?? null;
  const baseline = rows.weightBefore ?? (rows.weighIns.length > 1 ? rows.weighIns[0] : null);
  const weightChangeKg = latestInRange && baseline ? latestInRange.weightKg - baseline.weightKg : null;

  const weekFrom = addDaysIso(range.to, -6);
  const weekActiveMinutes = rows.activity
    .filter((row) => row.date >= weekFrom && row.date <= range.to)
    .reduce((sum, row) => sum + row.activeMinutes, 0);

  const targets: DashboardTargets = {
    calories: nutrientTarget("calories", profile ?? {}),
    carbs: nutrientTarget("carbs", profile ?? {}),
    sugar: nutrientTarget("sugar", profile ?? {}),
    protein: nutrientTarget("protein", profile ?? {}),
    fat: nutrientTarget("fat", profile ?? {}),
    fiber: nutrientTarget("fiber", profile ?? {}),
    water: waterTarget(profile),
    steps: stepTarget(profile),
    weeklyActiveMinutes: HEALTH_LIMITS.activity.weeklyActiveMinGoal,
    weightKg: profile?.targetWeightKg ?? null,
  };

  const hasLogs =
    rows.weighIns.length > 0 ||
    days.some((day) => day.calories > 0 || day.waterMl > 0 || day.steps > 0 || day.workouts > 0) ||
    rows.food.some((row) => row.date >= range.from && row.date <= range.to);

  return {
    range,
    days,
    totals,
    averages,
    previousTotals: sumDays(previousDays),
    latestWeight: latestInRange ?? rows.weightBefore,
    weightChangeKg,
    micros,
    weekActiveMinutes,
    targets,
    hasLogs,
  };
}

// ---------------------------------------------------------------------------
// Deltas
// ---------------------------------------------------------------------------

export type DashboardDelta = {
  change: number;
  // change ÷ previous × 100; null when the previous window was 0.
  pct: number | null;
};

// Change of a range sum against the previous window of the same length, so
// comparing sums and comparing daily averages give the same percentage.
export function dashboardDelta(data: HealthDashboardData, key: DashboardSumKey): DashboardDelta {
  const current = data.totals[key];
  const previous = data.previousTotals[key];
  return { change: current - previous, pct: previous > 0 ? ((current - previous) / previous) * 100 : null };
}

// ---------------------------------------------------------------------------
// Chart ticks (HT-DASH-04)
// ---------------------------------------------------------------------------

const tickNumber = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

// 950 → "950", 1200 → "1.2k", 12000 → "12k".
export function formatCompactTick(value: number): string {
  if (Math.abs(value) < 1000) return tickNumber.format(value);
  return `${tickNumber.format(value / 1000)}k`;
}

// Millilitres as litres: 0 → "0 L", 500 → "0.5 L", 2500 → "2.5 L".
export function formatLitreTick(valueMl: number): string {
  return `${tickNumber.format(valueMl / 1000)} L`;
}

// True when a chart would only draw zeros.
export function isEmptySeries(days: readonly DashboardDay[], keys: readonly DashboardSumKey[]): boolean {
  return days.every((day) => keys.every((key) => day[key] === 0));
}
