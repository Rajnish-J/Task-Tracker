import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.carbs.label };

export default function HealthCarbsPage() {
  return <HealthMetricPage metric="carbs" comingIn="spec 5" />;
}
