import type { Metadata } from "next";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.steps.label };

// Accepts ?add=steps.
export default async function HealthStepsPage() {
  const today = await getHealthToday();
  return (
    <HealthMetricPage
      metric="steps"
      comingIn="spec 7"
      actions={<ActivityLogDialog today={today} mode="steps" deepLink />}
    />
  );
}
