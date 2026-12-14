import type { Metadata } from "next";

import { NutritionDetailPage } from "@/components/health/nutrition-detail-view";
import { HEALTH_METRICS } from "@/lib/health/metrics";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.protein.label };

// Spec 5 HT-NUTRI-04: accepts ?range=, ?add=food and ?entry=<id>.
export default function HealthProteinPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <NutritionDetailPage metric="protein" searchParams={searchParams} />;
}
