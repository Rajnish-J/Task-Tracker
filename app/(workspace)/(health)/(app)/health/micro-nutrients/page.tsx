import type { Metadata } from "next";

import { MicroNutrientsPage } from "@/components/health/micro-nutrients-view";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.micros.label };

// Spec 5 HT-NUTRI-05: accepts ?range= and ?add=food.
export default function HealthMicroNutrientsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MicroNutrientsPage searchParams={searchParams} />;
}
