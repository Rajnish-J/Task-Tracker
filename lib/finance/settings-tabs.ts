// The finance settings tabs, in order. `?tab=` keeps the open one across
// reloads and makes each linkable. Kept out of the "use client" view so the
// server page can parse `?tab=`.
export const FINANCE_SETTINGS_TABS = [
  { value: "general", label: "General" },
  { value: "appearance", label: "Appearance" },
  { value: "notifications", label: "Notifications" },
  { value: "security", label: "Security" },
  { value: "finance", label: "Finance" },
] as const;

export type FinanceSettingsTab = (typeof FINANCE_SETTINGS_TABS)[number]["value"];

export const DEFAULT_FINANCE_SETTINGS_TAB: FinanceSettingsTab = "general";

export function parseFinanceSettingsTab(raw: string | string[] | undefined): FinanceSettingsTab {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return FINANCE_SETTINGS_TABS.some((tab) => tab.value === value)
    ? (value as FinanceSettingsTab)
    : DEFAULT_FINANCE_SETTINGS_TAB;
}
