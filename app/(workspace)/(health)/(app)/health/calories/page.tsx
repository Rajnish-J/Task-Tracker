import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.calories.label };

export default function HealthCaloriesPage() {
  return <HealthMetricPage metric="calories" comingIn="spec 5" />;
}
