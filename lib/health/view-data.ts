import type { BodyMetric, HealthProfile } from "@/lib/db/schema";
import {
  needsRecalculation,
  profileTargetInput,
  storedTargets,
  tryCalculateHealthTargets,
  type TargetCalculation,
} from "@/lib/health/calculations";

// Serializable shapes that server pages hand to the client health views.

export function toWeightRow(metric: BodyMetric) {
  return {
    id: metric.id,
    logDate: metric.logDate,
    weightKg: metric.weightKg,
    bodyFatPct: metric.bodyFatPct,
    waistCm: metric.waistCm,
    chestCm: metric.chestCm,
    hipCm: metric.hipCm,
    notes: metric.notes,
    loggedAt: metric.loggedAt?.toISOString() ?? null,
  };
}

// Prefill for the weigh-in dialog from the latest weigh-in.
export function toPrefill(metric: BodyMetric | null) {
  if (!metric) return null;
  const { id: _id, ...rest } = toWeightRow(metric);
  void _id;
  return rest;
}

// What "Recalculate" would produce now, or null if the profile can't be
// calculated yet.
export function recalculationPreview(profile: HealthProfile, today: string): TargetCalculation | null {
  return tryCalculateHealthTargets(profileTargetInput(profile), today);
}

// Props for the "Recalculate targets?" hint, present only when the weight has
// moved ≥ 2 kg since the targets were calculated.
export function recalcHint(profile: HealthProfile, today: string) {
  if (!needsRecalculation(profile)) return null;
  return {
    currentWeightKg: profile.currentWeightKg!,
    targetsWeightKg: profile.targetsWeightKg!,
    current: storedTargets(profile),
    preview: recalculationPreview(profile, today),
  };
}
