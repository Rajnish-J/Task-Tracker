import { HEALTH_TARGET_KEYS, type HealthTargetKey } from "@/lib/health/calculations";
import type { Sex } from "@/lib/health/constants";
import { toFieldErrors, updateHealthSettingsSchema, type FieldErrors, type HealthSettingsSection } from "@/lib/health/validation";

import type { HealthProfile } from "./types";

export type SettingsValues = {
  dateOfBirth: string; sex: string; heightCm: string; goal: string; targetWeightKg: string; weeklyRateKg: string; activityLevel: string;
} & Record<HealthTargetKey, string>;

const str = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v));

export function settingsFromProfile(p: HealthProfile): SettingsValues {
  const targets = Object.fromEntries(HEALTH_TARGET_KEYS.map((k) => [k, str(p[k])])) as Record<HealthTargetKey, string>;
  return {
    dateOfBirth: str(p.dateOfBirth), sex: p.sex, heightCm: str(p.heightCm), goal: p.goal, targetWeightKg: str(p.targetWeightKg),
    weeklyRateKg: str(p.weeklyRateKg), activityLevel: p.activityLevel, ...targets,
  };
}

const FIELDS: Record<HealthSettingsSection, readonly string[]> = {
  profile: ["dateOfBirth", "sex", "heightCm"],
  goal: ["goal", "targetWeightKg", "weeklyRateKg"],
  activity: ["activityLevel"],
  targets: HEALTH_TARGET_KEYS,
  units: ["unitSystem"],
};

// One section per request, as on the web: only that section's fields plus its name.
export function sectionBody(section: HealthSettingsSection, v: SettingsValues): Record<string, string> {
  const all: Record<string, string> = { ...v, unitSystem: "metric" };
  return { section, ...Object.fromEntries(FIELDS[section].map((k) => [k, all[k]])) };
}

export function validateSection(section: HealthSettingsSection, v: SettingsValues, today: string): FieldErrors {
  const r = updateHealthSettingsSchema(today, (v.sex || "other") as Sex).safeParse(sectionBody(section, v));
  return r.success ? {} : toFieldErrors(r.error);
}

export const EXPORT_FORMATS = [
  { value: "json", label: "All data (JSON)" },
  { value: "csv", label: "Weigh-ins (CSV)" },
] as const;

export const exportFileName = (format: "json" | "csv", today: string) => `health-export-${today}.${format}`;
