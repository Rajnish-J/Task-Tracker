// The health settings tabs, in order. `?tab=` keeps the open one across
// reloads and makes each linkable (the dashboard links to ?tab=targets).
// Kept out of the "use client" view so the server page can parse `?tab=`.
export const HEALTH_SETTINGS_TABS = [
  { value: "general", label: "General" },
  { value: "appearance", label: "Appearance" },
  { value: "notifications", label: "Notifications" },
  { value: "security", label: "Security" },
  { value: "body", label: "Body" },
  { value: "goal", label: "Goal & activity" },
  { value: "targets", label: "Targets" },
  { value: "data", label: "Units & data" },
] as const;

export type HealthSettingsTab = (typeof HEALTH_SETTINGS_TABS)[number]["value"];

export const DEFAULT_HEALTH_SETTINGS_TAB: HealthSettingsTab = "general";

export function parseHealthSettingsTab(raw: string | string[] | undefined): HealthSettingsTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  // "account" was the old name of the General tab; keep old links working.
  if (value === "account") return DEFAULT_HEALTH_SETTINGS_TAB;
  return HEALTH_SETTINGS_TABS.some((tab) => tab.value === value)
    ? (value as HealthSettingsTab)
    : DEFAULT_HEALTH_SETTINGS_TAB;
}
