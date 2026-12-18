// Response shapes of the /api/v1/health routes (mirrors the route handlers).
import type { HealthTargets } from "@/lib/health/calculations";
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

// Mirrors DashboardCardModel in lib/health/dashboard-cards.ts, which imports the web's icon library.
export type DashboardCardModel = {
  key: string; value: string; unit: string; caption: string;
  progress: { ratio: number; pct: number; label: string } | null;
  tone: "good" | "warn" | "bad" | "neutral";
  detail: string; extra: string | null;
  delta: { text: string; direction: "up" | "down" | "flat" } | null;
  ariaLabel: string;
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

// Declared here, not imported from lib/health/data.ts or food-import-form.ts: those pull the
// database and Next.js into the mobile type check (they are the server's modules).
import type { FoodBaseUnit, FoodCategory, FoodDiet, FoodServing } from "@/lib/health/constants";
import type { FoodSearchResult } from "@/lib/health/food-ranking";
import type { Nutrients, NutrientKey } from "@/lib/health/nutrients";

export type FoodDetail = {
  id: string; name: string; brand: string | null; category: FoodCategory; cuisine: string; baseUnit: FoodBaseUnit;
  servingLabel: string | null; servingSizeG: number | null; source: string | null; sourceRef: string | null;
  isVerified: boolean; isCustom: boolean; aliases: string[]; diet: FoodDiet | null; servings: FoodServing[];
  providedNutrients: NutrientKey[]; editedAt: string | null; nutrients: Nutrients;
};

export type FoodCatalogPage = { rows: FoodSearchResult[]; total: number; page: number; pageCount: number; pageSize: number };

export type FoodImportPreview = {
  format: string; fileName: string;
  summary: { totalRows: number; validRows: number; errorRows: number; duplicateRows: number; warningRows: number };
  rows: { row: number; name: string; brand: string | null; calories: number; status: "ok" | "warning" }[];
  errors: { row: number; field?: string; message: string }[];
  warnings: { row: number; field?: string; message: string }[];
  payloadHash: string;
};
