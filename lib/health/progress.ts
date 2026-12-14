import type { HealthGoal } from "./constants";
import { addDaysIso, daysBetween } from "./dates";

// Weight progress and dashboard insights (spec 3 HT-METRIC-04/06). Pure: the
// caller passes the weigh-ins and `today`. Copy produced here is neutral and
// non-medical.

export type WeightPoint = { date: string; weightKg: number };

// Pace windows. With at least SMOOTHING_MIN_SPAN_DAYS of data, pace compares
// the mean of the first and last SMOOTHING_DAYS of the window, so one salty
// dinner can't flip the status.
export const PACE_WINDOW_DAYS = 28;
export const SMOOTHING_MIN_SPAN_DAYS = 14;
export const SMOOTHING_DAYS = 7;
export const MIN_PACE_SPAN_DAYS = 3;
// Maintain goal: within ±this of the reference weight counts as on track.
export const MAINTAIN_BAND_KG = 1;
// Pace ratio to plan: ≥ AHEAD is ahead, ≥ ON_TRACK is on track, else behind.
const AHEAD_RATIO = 1.25;
const ON_TRACK_RATIO = 0.75;
// Below this many kg/week toward the goal, treat pace as zero (no ETA).
const MIN_MEANINGFUL_PACE = 0.05;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

// Ascending by date with one point per day (the last one given wins).
export function normalizeWeights(points: WeightPoint[]): WeightPoint[] {
  const byDay = new Map<string, number>();
  for (const point of points) byDay.set(point.date, point.weightKg);
  return [...byDay.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, weightKg]) => ({ date, weightKg }));
}

// Signed last − first, or null with fewer than two points.
export function weightChange(points: WeightPoint[]): number | null {
  const sorted = normalizeWeights(points);
  if (sorted.length < 2) return null;
  return round1(sorted[sorted.length - 1].weightKg - sorted[0].weightKg);
}

// Signed kg per week between two weigh-ins, or null when they're on the same day.
export function weeklyRate(first: WeightPoint, last: WeightPoint): number | null {
  const days = daysBetween(first.date, last.date);
  if (days <= 0) return null;
  return round2(((last.weightKg - first.weightKg) / days) * 7);
}

// Trailing average over the previous `window` calendar days (inclusive) at
// each weigh-in.
export function movingAverage(points: WeightPoint[], window = SMOOTHING_DAYS): WeightPoint[] {
  const sorted = normalizeWeights(points);
  return sorted.map((point, index) => {
    const start = addDaysIso(point.date, -(window - 1));
    let sum = 0;
    let count = 0;
    for (let i = index; i >= 0 && sorted[i].date >= start; i--) {
      sum += sorted[i].weightKg;
      count++;
    }
    return { date: point.date, weightKg: round2(sum / count) };
  });
}

export type PaceMeasurement = {
  // Signed kg/week.
  kgPerWeek: number;
  spanDays: number;
  smoothed: boolean;
};

// Actual pace over the trailing PACE_WINDOW_DAYS ending at the latest
// weigh-in, or null when the data can't support one (< 2 weigh-ins or a span
// under MIN_PACE_SPAN_DAYS).
export function measurePace(points: WeightPoint[]): PaceMeasurement | null {
  const sorted = normalizeWeights(points);
  if (sorted.length < 2) return null;
  const latest = sorted[sorted.length - 1];
  const windowStart = addDaysIso(latest.date, -(PACE_WINDOW_DAYS - 1));
  const window = sorted.filter((point) => point.date >= windowStart);
  if (window.length < 2) return null;
  const spanDays = daysBetween(window[0].date, latest.date);
  if (spanDays < MIN_PACE_SPAN_DAYS) return null;

  if (spanDays >= SMOOTHING_MIN_SPAN_DAYS) {
    const headEnd = addDaysIso(window[0].date, SMOOTHING_DAYS - 1);
    const tailStart = addDaysIso(latest.date, -(SMOOTHING_DAYS - 1));
    const head = window.filter((point) => point.date <= headEnd);
    const tail = window.filter((point) => point.date >= tailStart);
    const mean = (list: WeightPoint[], pick: (p: WeightPoint) => number) =>
      list.reduce((sum, p) => sum + pick(p), 0) / list.length;
    const dayIndex = (p: WeightPoint) => daysBetween(window[0].date, p.date);
    const elapsed = mean(tail, dayIndex) - mean(head, dayIndex);
    if (elapsed > 0) {
      const delta = mean(tail, (p) => p.weightKg) - mean(head, (p) => p.weightKg);
      return { kgPerWeek: round2((delta / elapsed) * 7), spanDays, smoothed: true };
    }
  }

  const rate = weeklyRate(window[0], latest);
  return rate === null ? null : { kgPerWeek: rate, spanDays, smoothed: false };
}

export type GoalStatus = "on_track" | "ahead" | "behind" | "reached" | "off_range";

export const GOAL_STATUS_LABELS: Record<GoalStatus, string> = {
  on_track: "On track",
  ahead: "Ahead",
  behind: "Behind",
  reached: "Goal reached",
  off_range: "Outside range",
};

export type GoalProgressInput = {
  goal: HealthGoal;
  targetWeightKg: number | null;
  // Planned kg/week (positive).
  weeklyRateKg: number;
};

export type GoalProgress =
  | { kind: "empty" }
  | {
      kind: "weight";
      goal: HealthGoal;
      startWeightKg: number;
      currentWeightKg: number;
      latestDate: string;
      targetWeightKg: number | null;
      // Signed target − current; null without a target.
      remainingKg: number | null;
      // 0–100 from start to target (lose/gain with a target).
      progressPct: number | null;
      // Maintain goal: the on-track band.
      band: { min: number; max: number } | null;
      // Planned signed kg/week (0 for maintain).
      plannedKgPerWeek: number;
      pace: PaceMeasurement | null;
      // null = not enough data yet.
      status: GoalStatus | null;
      // Shown only while moving toward the goal at a meaningful pace.
      daysRemaining: number | null;
      etaDate: string | null;
    };

// "Am I on track?" from the full weigh-in history (oldest first or any order).
export function goalProgress(input: GoalProgressInput, points: WeightPoint[]): GoalProgress {
  const sorted = normalizeWeights(points);
  if (sorted.length === 0) return { kind: "empty" };
  const start = sorted[0];
  const latest = sorted[sorted.length - 1];
  const current = latest.weightKg;
  const pace = measurePace(sorted);
  const target = input.targetWeightKg;

  if (input.goal === "maintain") {
    const reference = target ?? start.weightKg;
    const band = { min: round1(reference - MAINTAIN_BAND_KG), max: round1(reference + MAINTAIN_BAND_KG) };
    // Judge the band on the recent average, not a single weigh-in.
    const recent = movingAverage(sorted).at(-1)!.weightKg;
    const status: GoalStatus | null = pace
      ? recent >= band.min && recent <= band.max
        ? "on_track"
        : "off_range"
      : null;
    return {
      kind: "weight",
      goal: input.goal,
      startWeightKg: start.weightKg,
      currentWeightKg: current,
      latestDate: latest.date,
      targetWeightKg: target,
      remainingKg: target === null ? null : round1(target - current),
      progressPct: null,
      band,
      plannedKgPerWeek: 0,
      pace,
      status,
      daysRemaining: null,
      etaDate: null,
    };
  }

  const direction = input.goal === "lose" ? -1 : 1;
  const plannedKgPerWeek = direction * input.weeklyRateKg;
  const remainingKg = target === null ? null : round1(target - current);
  const reached = remainingKg !== null && remainingKg * direction <= 0;

  let progressPct: number | null = null;
  if (target !== null) {
    const total = target - start.weightKg;
    if (total * direction <= 0) {
      // Started at or past the target.
      progressPct = reached ? 100 : 0;
    } else {
      progressPct = Math.round(Math.min(100, Math.max(0, ((current - start.weightKg) / total) * 100)));
    }
  }

  let status: GoalStatus | null = null;
  let daysRemaining: number | null = null;
  let etaDate: string | null = null;

  if (reached) {
    status = "reached";
  } else if (pace) {
    // kg/week in the goal's direction (negative = moving away).
    const toward = pace.kgPerWeek * direction;
    const planned = input.weeklyRateKg;
    if (planned > 0 && toward >= planned * AHEAD_RATIO) status = "ahead";
    else if (planned > 0 && toward >= planned * ON_TRACK_RATIO) status = "on_track";
    else status = "behind";

    if (remainingKg !== null && toward >= MIN_MEANINGFUL_PACE) {
      daysRemaining = Math.ceil((Math.abs(remainingKg) / toward) * 7);
      etaDate = addDaysIso(latest.date, daysRemaining);
    }
  }

  return {
    kind: "weight",
    goal: input.goal,
    startWeightKg: start.weightKg,
    currentWeightKg: current,
    latestDate: latest.date,
    targetWeightKg: target,
    remainingKg,
    progressPct,
    band: null,
    plannedKgPerWeek,
    pace,
    status,
    daysRemaining,
    etaDate,
  };
}

// One-line comparison of the range's actual rate with the plan, for the weight
// page. null without two weigh-ins on different days.
export function rangePaceSummary(points: WeightPoint[], input: GoalProgressInput): string | null {
  const sorted = normalizeWeights(points);
  if (sorted.length < 2) return null;
  const rate = weeklyRate(sorted[0], sorted[sorted.length - 1]);
  if (rate === null) return null;
  const actual = `${formatSignedKg(rate)}/week`;
  if (input.goal === "maintain") {
    return Math.abs(rate) <= 0.25
      ? `Your weight changed ${actual} over this range, steady for a maintain goal.`
      : `Your weight changed ${actual} over this range.`;
  }
  const planned = `${formatSignedKg((input.goal === "lose" ? -1 : 1) * input.weeklyRateKg)}/week`;
  const toward = rate * (input.goal === "lose" ? -1 : 1);
  const comparison =
    toward >= input.weeklyRateKg * AHEAD_RATIO
      ? "faster than"
      : toward >= input.weeklyRateKg * ON_TRACK_RATIO
        ? "in line with"
        : "slower than";
  return `You're changing ${actual} over this range, ${comparison} your plan of ${planned}.`;
}

// "−0.4 kg", "+1.2 kg", "0.0 kg".
export function formatSignedKg(value: number): string {
  const rounded = round1(value);
  if (rounded === 0) return "0.0 kg";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(1)} kg`;
}

// ---------------------------------------------------------------------------
// Insights (calories, steps, hydration)
// ---------------------------------------------------------------------------

export const INSIGHT_WINDOW_DAYS = 7;
export const MIN_INSIGHT_DAYS = 3;

export type DailyTotals = {
  date: string;
  calories: number;
  steps: number;
  // Estimated kcal burned by logged activity (spec 7).
  burned: number;
  waterMl: number;
};

export type Insight = {
  key: "calories" | "steps" | "water" | "net";
  label: string;
  // null = not enough data yet.
  text: string | null;
  loggedDays: number;
};

const formatInt = (value: number) => Math.round(value).toLocaleString("en-US");

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

// A day counts as logged for a metric when it has a non-zero total.
export function buildInsights(
  days: DailyTotals[],
  targets: { calorieTarget: number | null; stepTarget: number; waterTargetMl: number },
): Insight[] {
  const calorieDays = days.filter((day) => day.calories > 0);
  const stepDays = days.filter((day) => day.steps > 0);
  const waterDays = days.filter((day) => day.waterMl > 0);

  const calories: Insight = { key: "calories", label: "Calories", text: null, loggedDays: calorieDays.length };
  if (calorieDays.length >= MIN_INSIGHT_DAYS) {
    const avg = average(calorieDays.map((day) => day.calories));
    if (targets.calorieTarget) {
      const diff = avg - targets.calorieTarget;
      const relation =
        Math.abs(diff) < 50
          ? `close to your ${formatInt(targets.calorieTarget)} kcal target`
          : `${formatInt(Math.abs(diff))} ${diff > 0 ? "above" : "below"} your ${formatInt(targets.calorieTarget)} kcal target`;
      calories.text = `Averaging ${formatInt(avg)} kcal a day over ${calorieDays.length} logged days, ${relation}.`;
    } else {
      calories.text = `Averaging ${formatInt(avg)} kcal a day over ${calorieDays.length} logged days.`;
    }
  }

  const steps: Insight = { key: "steps", label: "Steps", text: null, loggedDays: stepDays.length };
  if (stepDays.length >= MIN_INSIGHT_DAYS) {
    const avg = average(stepDays.map((day) => day.steps));
    const pct = Math.round((avg / targets.stepTarget) * 100);
    steps.text = `Averaging ${formatInt(avg)} steps a day, ${pct}% of your ${formatInt(targets.stepTarget)} target.`;
  }

  const water: Insight = { key: "water", label: "Hydration", text: null, loggedDays: waterDays.length };
  if (waterDays.length >= MIN_INSIGHT_DAYS) {
    const hit = waterDays.filter((day) => day.waterMl >= targets.waterTargetMl).length;
    water.text = `Reached your ${formatInt(targets.waterTargetMl)} ml water target on ${hit} of ${waterDays.length} logged days.`;
  }

  // Net = eaten − estimated burn (spec 7 HT-ACT-02). A secondary insight
  // only: the calorie target always counts intake, never intake minus burn.
  const net: Insight = { key: "net", label: "Net calories", text: null, loggedDays: calorieDays.length };
  if (calorieDays.length >= MIN_INSIGHT_DAYS) {
    const burnedOnLoggedDays = calorieDays.reduce((sum, day) => sum + day.burned, 0);
    if (burnedOnLoggedDays > 0) {
      const avgNet = average(calorieDays.map((day) => day.calories - day.burned));
      net.text = `About ${formatInt(avgNet)} kcal a day after an estimated ${formatInt(burnedOnLoggedDays / calorieDays.length)} kcal burned. Your target still counts what you eat.`;
    } else {
      net.text = "No burn logged on days with meals, so net matches what you ate.";
    }
  }

  return [calories, steps, water, net];
}
