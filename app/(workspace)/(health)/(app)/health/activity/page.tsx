import type { Metadata } from "next";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.activity.label };

// Accepts ?add=workout.
export default async function HealthActivityPage() {
  const today = await getHealthToday();
  return (
    <HealthMetricPage
      metric="activity"
      comingIn="spec 7"
      actions={<ActivityLogDialog today={today} mode="workout" deepLink />}
    />
  );
}
