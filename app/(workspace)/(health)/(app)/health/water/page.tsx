import type { Metadata } from "next";

import { HealthHeader } from "@/components/health/health-header";
import { WaterDetailView } from "@/components/health/water-detail-view";
import { WaterLogDialog } from "@/components/health/water-log-dialog";
import { HEALTH_RANGE_LABELS } from "@/lib/health/constants";
import { getHealthProfile, getWaterLogs } from "@/lib/health/data";
import { rangeBounds } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthTimeZone, getHealthToday } from "@/lib/health/today";
import { summarizeWater, waterTarget } from "@/lib/health/water";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.water.label };

// Spec 6 HT-WATER-03: accepts ?range= and ?add=water.
export default async function HealthWaterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { range } = parseHealthRange((await searchParams).range);
  const [today, timeZone] = await Promise.all([getHealthToday(), getHealthTimeZone()]);
  const { from, to } = rangeBounds(range, today);
  const [profile, rows] = await Promise.all([getHealthProfile(), getWaterLogs(from, to)]);
  const target = waterTarget(profile);

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.water.label}
        description={HEALTH_METRICS.water.description}
        actions={<WaterLogDialog today={today} deepLink />}
      />
      <WaterDetailView
        summary={summarizeWater(rows, from, to, target.value)}
        target={target}
        today={today}
        timeZone={timeZone}
        rangeLabel={HEALTH_RANGE_LABELS[range]}
      />
    </>
  );
}
