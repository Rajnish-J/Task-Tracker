import { cookies } from "next/headers";

import { HealthDashboardSkeleton } from "@/components/health/health-dashboard-skeleton";
import { HEALTH_DASHBOARD_VIEW_COOKIE, parseHealthDashboardView } from "@/lib/health/dashboard-view";

// The dashboard's first load, in the shape of the view the user last picked.
// It sits in the (dashboard) route group so it covers /health only; the metric
// pages keep the generic skeleton in ../loading.tsx.
export default async function HealthDashboardLoading() {
  const view = parseHealthDashboardView((await cookies()).get(HEALTH_DASHBOARD_VIEW_COOKIE)?.value);
  return <HealthDashboardSkeleton view={view} withHeader />;
}
