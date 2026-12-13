// Which layout the health dashboard shows: the overview (goal, insights,
// charts and recent activity) or the grid of metric cards. The user's pick is
// kept in a cookie so the server renders it directly, with no flash of the
// other view on load.

export const HEALTH_DASHBOARD_VIEWS = ["dashboard", "cards"] as const;
export type HealthDashboardView = (typeof HEALTH_DASHBOARD_VIEWS)[number];

export const HEALTH_DASHBOARD_VIEW_LABELS: Record<HealthDashboardView, string> = {
  dashboard: "Dashboard",
  cards: "Cards",
};

export const DEFAULT_HEALTH_DASHBOARD_VIEW: HealthDashboardView = "dashboard";
export const HEALTH_DASHBOARD_VIEW_COOKIE = "health-dashboard-view";

// Unknown or missing values fall back to the default view.
export function parseHealthDashboardView(value: string | null | undefined): HealthDashboardView {
  return (HEALTH_DASHBOARD_VIEWS as readonly string[]).includes(value ?? "")
    ? (value as HealthDashboardView)
    : DEFAULT_HEALTH_DASHBOARD_VIEW;
}
