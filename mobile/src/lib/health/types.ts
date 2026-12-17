// Response shapes of the /api/v1/health routes (mirrors the route handlers).
import type { HealthTargets } from "@/lib/health/calculations";
import type { DashboardCardModel } from "@/lib/health/dashboard-cards";
import type { DashboardDay } from "@/lib/health/dashboard";
import type { Insight } from "@/lib/health/progress";

export type HealthProfile = {
  dateOfBirth: string | null; sex: string; heightCm: number; currentWeightKg: number | null; targetWeightKg: number | null;
  goal: string; weeklyRateKg: number; activityLevel: string; unitSystem?: string;
} & Partial<HealthTargets>;

export type ProfileResponse = {
  profile: HealthProfile | null;
  targets: HealthTargets | null;
  latestMetric: { weightKg: number; logDate: string } | null;
  recalc: unknown;
};


export type RecentActivityRow = {
  id: string; logDate: string; type: string; steps: number | null; durationMin: number | null; caloriesBurned: number | null; loggedAt?: string | null; createdAt: string;
};

export type DashboardResponse = {
  view: { range: string; today: string; anchor: string; from: string; to: string; days: number; label: string };
  data: { days: DashboardDay[]; hasLogs: boolean; range: { dates: string; label: string } };
  cards: DashboardCardModel[];
  progress: { kind: "empty" } | { kind: "weight"; currentWeightKg: number; targetWeightKg: number | null; progressPct: number | null; remainingKg: number | null; status: string | null };
  insights: Insight[];
  insightWindowDays: number;
  recent: {
    meals: { id: string; mealType: string; items: number; calories: number; loggedAt: string }[];
    water: { id: string; logDate: string; amountMl: number; loggedAt: string }[];
    activity: RecentActivityRow[];
    latestWeighIn: { weightKg: number; logDate: string } | null;
  };
};
