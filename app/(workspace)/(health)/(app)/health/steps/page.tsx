import type { Metadata } from "next";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { HealthHeader } from "@/components/health/health-header";
import { StepsDetailView } from "@/components/health/steps-detail-view";
import { mergeableStepEntries, stepHistoryFrom, stepTarget, summarizeSteps } from "@/lib/health/activity";
import { HEALTH_RANGE_LABELS } from "@/lib/health/constants";
import { getActivityLogs, getBurnWeight, getHealthProfile } from "@/lib/health/data";
import { rangeBounds } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.steps.label };

// Spec 7 HT-ACT-03: accepts ?range= and ?add=steps.
export default async function HealthStepsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { range } = parseHealthRange((await searchParams).range);
  const today = await getHealthToday();
  const { from, to } = rangeBounds(range, today);
  const historyFrom = stepHistoryFrom(from, to);
  const [profile, rows, burnWeight] = await Promise.all([
    getHealthProfile(),
    getActivityLogs(historyFrom, to),
    getBurnWeight(),
  ]);
  const target = stepTarget(profile);

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.steps.label}
        description={HEALTH_METRICS.steps.description}
        tabs="activity"
        actions={<ActivityLogDialog today={today} burnWeight={burnWeight} mode="steps" deepLink />}
      />
      <StepsDetailView
        summary={summarizeSteps(rows, from, to, target.value, historyFrom)}
        target={target}
        today={today}
        rangeLabel={HEALTH_RANGE_LABELS[range]}
        burnWeight={burnWeight}
        mergeable={mergeableStepEntries(rows, today)}
      />
    </>
  );
}
