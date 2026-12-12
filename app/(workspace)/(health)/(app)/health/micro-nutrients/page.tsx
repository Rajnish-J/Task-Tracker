import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.micros.label };

export default function HealthMicroNutrientsPage() {
  return <HealthMetricPage metric="micros" comingIn="spec 5" />;
}
