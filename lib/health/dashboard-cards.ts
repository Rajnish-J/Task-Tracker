import { HEALTH_LIMITS } from "./constants";
import { dashboardDelta, type DashboardSumKey, type HealthDashboardData } from "./dashboard";
import { formatIsoDate } from "./dates";
import type { HealthMetricKey } from "./metrics";
import { NUTRITION_METRIC_RULES, pctOfCalories, type DailyTarget } from "./nutrition";
import { formatSignedKg } from "./progress";
import { formatMl } from "./water";

// What each dashboard KPI card shows (spec 8 HT-DASH-03), derived only from
// getHealthDashboardData's output so a card never disagrees with the charts or
// the detail page. Pure, so the copy, the progress and the tones are tested.
//
// "Today" shows today's total; longer ranges show the daily average as the
// main number (comparable with a daily target) and the range total below it.
// Weight is a point in time and shows the latest weigh-in.

// The card grid, row by row (3 columns on desktop), so the tab order follows
// the visual order.
export const DASHBOARD_CARD_ORDER = [
  "calories",
  "carbs",
  "sugar",
  "protein",
  "fat",
  "fiber",
  "water",
  "steps",
  "activity",
  "weight",
  "micros",
] as const satisfies readonly HealthMetricKey[];

export type DashboardCardKey = (typeof DASHBOARD_CARD_ORDER)[number];

// good: on track · warn: near a limit · bad: over a limit or moving away from
// the goal · neutral: no judgement (the metric's own accent).
export type DashboardTone = "good" | "warn" | "bad" | "neutral";

export type DashboardCardModel = {
  key: DashboardCardKey;
  // The main number, formatted, and its unit ("1,840" + "kcal").
  value: string;
  unit: string;
  // "today", "avg / day", "latest · Mar 4", …
  caption: string;
  // Share of the target. `ratio` is uncapped (the bar caps itself); `pct` is
  // the real, rounded percentage shown as text.
  progress: { ratio: number; pct: number; label: string } | null;
  tone: DashboardTone;
  // The line under the bar: "of 2,000 kcal target · 160 left", or "Set a
  // target" before one exists.
  detail: string;
  // An optional second line ("12,880 kcal in 7 days", "42% of calories").
  extra: string | null;
  // Change against the previous window of the same length.
  delta: { text: string; direction: "up" | "down" | "flat" } | null;
  // Read in full by screen readers as the link's name.
  ariaLabel: string;
};

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

// Grams: one decimal below 10 g, whole grams above.
function formatGrams(value: number): string {
  return Math.abs(value) < 10 ? oneDecimal.format(value) : whole.format(value);
}

function ratioOf(value: number, target: number): number {
  return target > 0 ? value / target : 0;
}

// Calories and sugar: over the target/limit is bad, within 10% of it a
// warning, under it on track.
function limitTone(ratio: number): DashboardTone {
  if (ratio > 1) return "bad";
  if (ratio >= 0.9) return "warn";
  return "good";
}

function deltaOf(
  data: HealthDashboardData,
  key: DashboardSumKey,
): DashboardCardModel["delta"] {
  const { change, pct } = dashboardDelta(data, key);
  const versus = `vs ${data.range.previousLabel}`;
  if (pct === null) return data.totals[key] > 0 ? { text: `New ${versus}`, direction: "up" } : null;
  const rounded = Math.round(pct);
  if (rounded === 0) return { text: `Same as ${data.range.previousLabel}`, direction: "flat" };
  return { text: `${rounded > 0 ? "+" : ""}${rounded}% ${versus}`, direction: change > 0 ? "up" : "down" };
}

type NutrientCard = "calories" | "carbs" | "sugar" | "protein" | "fat" | "fiber";

// `semantic`: the card's colour reads on track / near / over (spec: calories
// and sugar); the others keep their accent. `kcalPerG`: shown as a share of
// calories (carbs and fat).
const NUTRIENT_CARD: Record<NutrientCard, { unit: "kcal" | "g"; kcalPerG: number | null; semantic: boolean }> = {
  calories: { unit: "kcal", kcalPerG: null, semantic: true },
  carbs: { unit: "g", kcalPerG: HEALTH_LIMITS.nutrition.kcalPerGram.carbs, semantic: false },
  sugar: { unit: "g", kcalPerG: null, semantic: true },
  protein: { unit: "g", kcalPerG: null, semantic: false },
  fat: { unit: "g", kcalPerG: HEALTH_LIMITS.nutrition.kcalPerGram.fat, semantic: false },
  fiber: { unit: "g", kcalPerG: null, semantic: false },
};

const LABELS: Record<DashboardCardKey, string> = {
  calories: "Calories",
  carbs: "Carbs",
  sugar: "Sugar",
  protein: "Protein",
  fat: "Fat",
  fiber: "Fiber",
  water: "Water",
  steps: "Steps",
  activity: "Workouts",
  weight: "Weight",
  micros: "Micronutrients",
};

function caption(data: HealthDashboardData): string {
  return data.range.days === 1 ? "today" : "avg / day";
}

function targetText(target: DailyTarget, formatted: string): string {
  const noun = target.kind === "limit" ? "limit" : "target";
  return `of ${formatted} ${target.source === "default" ? `(default ${noun})` : noun}`;
}

function nutrientCard(data: HealthDashboardData, key: NutrientCard): DashboardCardModel {
  const rule = NUTRIENT_CARD[key];
  const target = data.targets[key];
  const singleDay = data.range.days === 1;
  const primary = singleDay ? data.totals[key] : data.averages[key];
  const format = rule.unit === "kcal" ? (value: number) => whole.format(value) : formatGrams;
  const label = LABELS[key];

  let progress: DashboardCardModel["progress"] = null;
  let tone: DashboardTone = "neutral";
  let detail = "Set a target";
  if (target) {
    const ratio = ratioOf(primary, target.value);
    const pct = Math.round(ratio * 100);
    progress = { ratio, pct, label: `${pct}% of the daily ${target.kind}` };
    if (rule.semantic) tone = limitTone(ratio);
    else if (ratio >= 1) tone = "good";
    const gap = target.value - primary;
    // Protein and fiber are simply reached; the others can be gone past.
    let rest: string;
    if (gap > 0) rest = `${format(gap)} ${rule.unit} left`;
    else if (gap === 0 || !NUTRITION_METRIC_RULES[key].overIsBad) rest = "reached";
    else rest = `${format(-gap)} ${rule.unit} over`;
    detail = `${targetText(target, `${format(target.value)} ${rule.unit}`)} · ${rest}`;
  }

  let extra: string | null = null;
  if (rule.kcalPerG !== null) {
    const share = pctOfCalories(data.totals[key], rule.kcalPerG, data.totals.calories);
    extra = share === null ? "— of calories" : `${Math.round(share)}% of calories`;
  } else if (!singleDay) {
    extra = `${format(data.totals[key])} ${rule.unit} in ${data.range.days} days`;
  }

  const value = format(primary);
  return {
    key,
    value,
    unit: rule.unit,
    caption: caption(data),
    progress,
    tone,
    detail,
    extra,
    delta: deltaOf(data, key),
    ariaLabel: `${label}: ${value} ${rule.unit} ${singleDay ? "today" : "per day on average"}${
      progress ? `, ${progress.pct}% of ${target?.kind === "limit" ? "limit" : "target"}` : ", no target set"
    }. Open the ${label.toLowerCase()} page.`,
  };
}

function waterCard(data: HealthDashboardData): DashboardCardModel {
  const target = data.targets.water;
  const singleDay = data.range.days === 1;
  const primary = singleDay ? data.totals.waterMl : data.averages.waterMl;
  const ratio = ratioOf(primary, target.value);
  const pct = Math.round(ratio * 100);
  const left = target.value - primary;
  const value = whole.format(primary);
  return {
    key: "water",
    value,
    unit: "ml",
    caption: caption(data),
    progress: { ratio, pct, label: `${pct}% of the daily water target` },
    tone: ratio >= 1 ? "good" : "neutral",
    detail: `${targetText(target, formatMl(target.value))} · ${left <= 0 ? "reached" : `${formatMl(left)} left`}`,
    extra: singleDay ? null : `${formatMl(data.totals.waterMl, { litres: true })} in ${data.range.days} days`,
    delta: deltaOf(data, "waterMl"),
    ariaLabel: `Water: ${value} ml ${singleDay ? "today" : "per day on average"}, ${pct}% of target. Open the water page.`,
  };
}

function stepsCard(data: HealthDashboardData): DashboardCardModel {
  const target = data.targets.steps;
  const singleDay = data.range.days === 1;
  const primary = singleDay ? data.totals.steps : data.averages.steps;
  const ratio = ratioOf(primary, target.value);
  const pct = Math.round(ratio * 100);
  const left = target.value - primary;
  const value = whole.format(primary);
  return {
    key: "steps",
    value,
    unit: "steps",
    caption: caption(data),
    progress: { ratio, pct, label: `${pct}% of the daily step target` },
    tone: ratio >= 1 ? "good" : "neutral",
    detail: `${targetText(target, whole.format(target.value))} · ${left <= 0 ? "reached" : `${whole.format(left)} left`}`,
    extra: singleDay ? null : `${whole.format(data.totals.steps)} in ${data.range.days} days`,
    delta: deltaOf(data, "steps"),
    ariaLabel: `Steps: ${value} ${singleDay ? "today" : "per day on average"}, ${pct}% of target. Open the steps page.`,
  };
}

function workoutsCard(data: HealthDashboardData): DashboardCardModel {
  const { workouts, activeMinutes, burned } = data.totals;
  const goal = data.targets.weeklyActiveMinutes;
  const ratio = ratioOf(data.weekActiveMinutes, goal);
  const pct = Math.round(ratio * 100);
  const span = data.range.days === 1 ? "today" : `in ${data.range.days} days`;
  return {
    key: "activity",
    value: whole.format(workouts),
    unit: workouts === 1 ? "workout" : "workouts",
    caption: span,
    progress: { ratio, pct, label: `${pct}% of the weekly active-minute goal` },
    tone: ratio >= 1 ? "good" : "neutral",
    detail: `${whole.format(data.weekActiveMinutes)} of ${whole.format(goal)} min this week`,
    extra: `${whole.format(activeMinutes)} min active · ${burned > 0 ? `${whole.format(burned)} kcal burned (est.)` : "no burn logged"}`,
    delta: deltaOf(data, "activeMinutes"),
    ariaLabel: `Workouts: ${workouts} ${span}, ${whole.format(activeMinutes)} active minutes, ${pct}% of the weekly goal. Open the workouts page.`,
  };
}

function weightCard(data: HealthDashboardData): DashboardCardModel {
  const latest = data.latestWeight;
  const targetKg = data.targets.weightKg;
  if (!latest) {
    return {
      key: "weight",
      value: "—",
      unit: "kg",
      caption: "No weigh-in yet",
      progress: null,
      tone: "neutral",
      detail: targetKg !== null ? `Target ${oneDecimal.format(targetKg)} kg` : "Set a target",
      extra: null,
      delta: null,
      ariaLabel: "Weight: no weigh-in yet. Open the weight page.",
    };
  }

  const change = data.weightChangeKg;
  // Towards the target is good, away from it bad; without a target, no tone.
  let tone: DashboardTone = "neutral";
  if (targetKg !== null && change !== null && change !== 0) {
    const towards = Math.sign(targetKg - (latest.weightKg - change)) === Math.sign(change);
    tone = towards ? "good" : "bad";
  }
  const toGo = targetKg !== null ? targetKg - latest.weightKg : null;
  const value = oneDecimal.format(latest.weightKg);
  return {
    key: "weight",
    value,
    unit: "kg",
    caption: `latest · ${formatIsoDate(latest.date)}`,
    progress: null,
    tone,
    detail:
      targetKg === null
        ? "Set a target"
        : `Target ${oneDecimal.format(targetKg)} kg · ${
            toGo === null || Math.abs(toGo) < 0.05 ? "reached" : `${oneDecimal.format(Math.abs(toGo))} kg to go`
          }`,
    extra: change === null ? null : `${formatSignedKg(change)} since the range start`,
    delta: null,
    ariaLabel: `Weight: ${value} kg on ${formatIsoDate(latest.date)}${
      change === null ? "" : `, ${formatSignedKg(change)} over the range`
    }. Open the weight page.`,
  };
}

function microsCard(data: HealthDashboardData): DashboardCardModel {
  const { met, total, pct } = data.micros;
  return {
    key: "micros",
    value: whole.format(pct),
    unit: "%",
    caption: "coverage",
    progress: { ratio: total > 0 ? met / total : 0, pct, label: `${met} of ${total} nutrients met` },
    tone: met === total && total > 0 ? "good" : "neutral",
    detail: `${met} of ${total} nutrients met`,
    extra: data.range.days === 1 ? "Against daily references" : "Daily average vs references",
    delta: null,
    ariaLabel: `Micronutrients: ${met} of ${total} nutrients met. Open the micronutrients page.`,
  };
}

export function dashboardCards(data: HealthDashboardData): DashboardCardModel[] {
  return DASHBOARD_CARD_ORDER.map((key) => {
    switch (key) {
      case "water":
        return waterCard(data);
      case "steps":
        return stepsCard(data);
      case "activity":
        return workoutsCard(data);
      case "weight":
        return weightCard(data);
      case "micros":
        return microsCard(data);
      default:
        return nutrientCard(data, key);
    }
  });
}
