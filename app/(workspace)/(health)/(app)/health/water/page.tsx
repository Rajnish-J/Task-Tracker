import type { Metadata } from "next";

import { HealthHeader } from "@/components/health/health-header";
import { WaterDetailView } from "@/components/health/water-detail-view";
import { HealthAddButton } from "@/components/health/health-add-button";
import { getHealthProfile, getWaterLogs } from "@/lib/health/data";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { getHealthView } from "@/lib/health/view-range";
import { getHealthTimeZone } from "@/lib/health/today";
import { summarizeWater, waterTarget } from "@/lib/health/water";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.water.label };

// Spec 6 HT-WATER-03: accepts ?range= and ?add=water.
export default async function HealthWaterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ today, from, to, rangeLabel }, timeZone] = await Promise.all([
    getHealthView(await searchParams),
    getHealthTimeZone(),
  ]);
  const [profile, rows] = await Promise.all([getHealthProfile(), getWaterLogs(from, to)]);
  const target = waterTarget(profile);

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.water.label}
        description={HEALTH_METRICS.water.description}
        actions={<HealthAddButton metric="water" />}
      />
      <WaterDetailView
        summary={summarizeWater(rows, from, to, target.value)}
        target={target}
        today={today}
        timeZone={timeZone}
        rangeLabel={rangeLabel}
      />
    </>
  );
}
