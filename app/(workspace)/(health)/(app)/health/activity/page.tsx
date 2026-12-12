import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.activity.label };

export default function HealthActivityPage() {
  return <HealthMetricPage metric="activity" comingIn="spec 7" />;
}
