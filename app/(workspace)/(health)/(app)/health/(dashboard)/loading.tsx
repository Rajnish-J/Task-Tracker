import { HealthDashboardSkeleton } from "@/components/health/health-dashboard-skeleton";

// The dashboard's first load. It sits in the (dashboard) route group so it
// covers /health only; the metric pages keep the generic skeleton in
// ../loading.tsx. Range changes swap in the same skeleton below the header
// (HealthRangePending), so both shapes match the final page.
export default function HealthDashboardLoading() {
  return <HealthDashboardSkeleton withHeader />;
}
