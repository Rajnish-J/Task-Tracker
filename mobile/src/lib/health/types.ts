// Response shapes of the /api/v1/health routes (mirrors the route handlers).
import type { HealthTargets } from "@/lib/health/calculations";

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
