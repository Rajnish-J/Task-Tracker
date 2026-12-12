import type { Metadata } from "next";

import { HealthMetricPage } from "@/components/health/health-metric-page";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.fiber.label };

export default function HealthFiberPage() {
  return <HealthMetricPage metric="fiber" comingIn="spec 5" />;
}
