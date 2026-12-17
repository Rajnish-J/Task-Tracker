import { ACTIVITY_TYPE_LABELS, MEAL_TYPE_LABELS, type ActivityType, type MealType } from "@/lib/health/constants";
import { describeActivity } from "@/lib/health/activity";

export const DETAIL_METRICS = [
  { key: "calories", label: "Calories", unit: "kcal" },
  { key: "carbs", label: "Carbs", unit: "g" },
  { key: "sugar", label: "Sugar", unit: "g" },
  { key: "protein", label: "Protein", unit: "g" },
  { key: "fat", label: "Fat", unit: "g" },
  { key: "fiber", label: "Fibre", unit: "g" },
  { key: "micros", label: "Micronutrients", unit: "" },
  { key: "water", label: "Water", unit: "ml" },
  { key: "steps", label: "Steps", unit: "steps" },
  { key: "activity", label: "Workouts", unit: "min" },
  { key: "weight", label: "Weight", unit: "kg" },
] as const;
export type DetailKey = (typeof DETAIL_METRICS)[number]["key"];

export const detailMeta = (key: string) => DETAIL_METRICS.find((m) => m.key === key);
export const NUTRITION_KEYS = ["calories", "carbs", "sugar", "protein", "fat", "fiber"] as const;

export type DetailEntry = {
  id: string;
  kind: "food" | "water" | "activity" | "weight";
  title: string;
  subtitle: string;
  // Food: quantity and unit for the editor. Water: amount in ml.
  quantity?: number;
  unit?: string;
  mealType?: string;
};

const n = (v: number) => Math.round(v).toLocaleString("en-US");
const NUTRIENT_FIELD: Record<string, string> = { calories: "calories", carbs: "carbsG", sugar: "sugarG", protein: "proteinG", fat: "fatG", fiber: "fiberG" };
const timeOf = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "");

// The rows under a detail screen's chart, newest first, one shape for every metric.
export function detailEntries(metric: string, d: Record<string, any>): DetailEntry[] {
  if (metric in NUTRIENT_FIELD) {
    const field = NUTRIENT_FIELD[metric];
    return [...(d.entries ?? [])].reverse().map((e: any) => ({
      id: e.id, kind: "food" as const, title: e.foodName,
      subtitle: `${e.logDate} · ${MEAL_TYPE_LABELS[e.mealType as MealType] ?? e.mealType} · ${e.quantity} ${e.unit} · ${n(e[field])} ${metric === "calories" ? "kcal" : "g"}`,
      quantity: e.quantity, unit: e.unit, mealType: e.mealType,
    }));
  }
  if (metric === "water")
    return [...(d.entries ?? [])].reverse().map((e: any) => ({
      id: e.id, kind: "water" as const, title: `${n(e.amountMl)} ml`, subtitle: `${e.logDate} · ${timeOf(e.loggedAt)}`, quantity: e.amountMl,
    }));
  if (metric === "steps" || metric === "activity")
    return (d.summary?.entries ?? []).map((e: any) => ({
      id: e.id, kind: "activity" as const, title: describeActivity(e), subtitle: `${e.logDate} · ${ACTIVITY_TYPE_LABELS[e.type as ActivityType] ?? e.type} · ${timeOf(e.loggedAt ?? e.createdAt)}`,
    }));
  if (metric === "weight")
    return [...(d.rows ?? [])].reverse().map((e: any) => ({
      id: e.id, kind: "weight" as const, title: `${e.weightKg} kg`, subtitle: `${e.logDate} · ${timeOf(e.loggedAt)}`,
    }));
  return [];
}

// The series the chart draws: one point per day, label MM-DD.
export function detailSeries(metric: string, d: Record<string, any>): { label: string; value: number }[] {
  const pts = (list: { date: string; value?: number; minutes?: number; weightKg?: number }[] = [], key: "value" | "minutes" | "weightKg" = "value") =>
    list.map((p) => ({ label: p.date.slice(5), value: Number(p[key] ?? 0) }));
  if (metric in NUTRIENT_FIELD) return pts(d.series);
  if (metric === "water" || metric === "steps") return pts(d.summary?.series);
  if (metric === "activity") return pts(d.summary?.series, "minutes");
  if (metric === "weight") return (d.rows ?? []).map((r: any) => ({ label: r.logDate.slice(5), value: r.weightKg }));
  return [];
}

// The headline lines under the title.
export function detailSummary(metric: string, d: Record<string, any>): string[] {
  if (metric in NUTRIENT_FIELD) {
    const total = d.summary?.totals?.[NUTRIENT_FIELD[metric]] ?? 0;
    const days = d.view?.days ?? 1;
    const lines = [`Total ${n(total)} ${d.unit} · ${n(total / Math.max(1, days))} ${d.unit}/day`];
    if (d.target) lines.push(`${d.target.kind === "limit" ? "Limit" : "Target"} ${n(d.target.value)} ${d.unit}/day`);
    return lines;
  }
  if (metric === "water") return [`Total ${n(d.summary.totalMl)} ml · average ${n(d.summary.averageMl)} ml/day`, `Target ${n(d.target.value)} ml/day`];
  if (metric === "steps")
    return [`Total ${n(d.summary.total)} · average ${n(d.summary.average)}/day`, `Target ${n(d.target.value)} · met on ${d.summary.daysMet} days`, `Streak ${d.summary.streak}${d.summary.streakCapped ? "+" : ""} days`];
  if (metric === "activity") return [`${d.summary.workouts} workouts · ${n(d.summary.activeMinutes)} min · ${n(d.summary.burned)} kcal`, `This week ${n(d.summary.weekMinutes)} of ${n(d.summary.weeklyGoal)} min`];
  if (metric === "weight") {
    const lines = d.latest ? [`Latest ${d.latest.weightKg} kg (${d.latest.logDate})`] : ["No weigh-ins yet"];
    if (d.targetWeightKg) lines.push(`Target ${d.targetWeightKg} kg`);
    if (d.bmi) lines.push(`BMI ${d.bmi.value}`);
    if (d.paceSummary) lines.push(d.paceSummary);
    return lines;
  }
  return [];
}

// DELETE path and the restore path that takes the returned undo token.
export function entryPaths(kind: DetailEntry["kind"]) {
  switch (kind) {
    case "food": return { base: "/health/entries", restore: "/health/entries/restore" };
    case "water": return { base: "/health/water", restore: "/health/water/restore" };
    case "activity": return { base: "/health/activity", restore: "/health/activity/restore" };
    case "weight": return { base: "/health/weight", restore: null };
  }
}
