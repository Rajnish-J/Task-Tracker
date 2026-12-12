import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.fat.label };

export default function HealthFatPage() {
  return <HealthMetricPage metric="fat" comingIn="spec 5" />;
}
