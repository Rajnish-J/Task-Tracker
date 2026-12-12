import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.steps.label };

export default function HealthStepsPage() {
  return <HealthMetricPage metric="steps" comingIn="spec 7" />;
}
