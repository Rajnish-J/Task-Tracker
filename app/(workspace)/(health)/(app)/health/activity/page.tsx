import type { Metadata } from "next";

import { ActivityDetailView } from "@/components/health/activity-detail-view";
import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { HealthHeader } from "@/components/health/health-header";
import { parseActivityTypeFilter, stepHistoryFrom, summarizeActivity } from "@/lib/health/activity";
import { HEALTH_RANGE_LABELS } from "@/lib/health/constants";
import { getActivityLogs, getBurnWeight } from "@/lib/health/data";
import { rangeBounds } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.activity.label };

// Spec 7 HT-ACT-04: accepts ?range=, ?type= and ?add=workout.
export default async function HealthActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const { range } = parseHealthRange(params.range);
  const type = parseActivityTypeFilter(params.type);
  const today = await getHealthToday();
  const { from, to } = rangeBounds(range, today);
  const historyFrom = stepHistoryFrom(from, to);
  const [rows, burnWeight] = await Promise.all([getActivityLogs(historyFrom, to), getBurnWeight()]);

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.activity.label}
        description={HEALTH_METRICS.activity.description}
        tabs="activity"
        actions={<ActivityLogDialog today={today} burnWeight={burnWeight} mode="workout" deepLink />}
      />
      <ActivityDetailView
        summary={summarizeActivity(rows, from, to, type)}
        today={today}
        rangeLabel={HEALTH_RANGE_LABELS[range]}
        burnWeight={burnWeight}
      />
    </>
  );
}
