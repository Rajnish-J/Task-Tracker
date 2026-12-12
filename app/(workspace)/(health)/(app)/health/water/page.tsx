import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.water.label };

export default function HealthWaterPage() {
  return <HealthMetricPage metric="water" comingIn="spec 6" />;
}
