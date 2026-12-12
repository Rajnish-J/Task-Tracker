import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.protein.label };

export default function HealthProteinPage() {
  return <HealthMetricPage metric="protein" comingIn="spec 5" />;
}
