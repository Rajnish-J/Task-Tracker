import type { Metadata } from "next";

import { ActivityDetailView } from "@/components/health/activity-detail-view";
import { HealthAddButton } from "@/components/health/health-add-button";
import { HealthHeader } from "@/components/health/health-header";
import { parseActivityTypeFilter, stepHistoryFrom, summarizeActivity } from "@/lib/health/activity";
import { getActivityLogs, getBurnWeight } from "@/lib/health/data";
import { getHealthTimeZone } from "@/lib/health/today";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { getHealthView } from "@/lib/health/view-range";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.activity.label };

// Spec 7 HT-ACT-04: accepts ?range=, ?type= and ?add=workout.
export default async function HealthActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { today, from, to, rangeLabel } = await getHealthView(params);
  const type = parseActivityTypeFilter(params.type);
  const historyFrom = stepHistoryFrom(from, to);
  const [rows, burnWeight, timeZone] = await Promise.all([
    getActivityLogs(historyFrom, to),
    getBurnWeight(),
    getHealthTimeZone(),
  ]);

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.activity.label}
        description={HEALTH_METRICS.activity.description}
        tabs="activity"
        actions={<HealthAddButton metric="activity" />}
      />
      <ActivityDetailView
        summary={summarizeActivity(rows, from, to, type)}
        today={today}
        timeZone={timeZone}
        rangeLabel={rangeLabel}
        burnWeight={burnWeight}
      />
    </>
  );
}
