import type { Metadata } from "next";

import { HealthAddButton } from "@/components/health/health-add-button";
import { HealthHeader } from "@/components/health/health-header";
import { StepsDetailView } from "@/components/health/steps-detail-view";
import { mergeableStepEntries, stepHistoryFrom, stepTarget, summarizeSteps } from "@/lib/health/activity";
import { getActivityLogs, getBurnWeight, getHealthProfile } from "@/lib/health/data";
import { getHealthTimeZone } from "@/lib/health/today";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import { getHealthView } from "@/lib/health/view-range";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: HEALTH_METRICS.steps.label };

// Spec 7 HT-ACT-03: accepts ?range= and ?add=steps.
export default async function HealthStepsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { today, from, to, rangeLabel } = await getHealthView(await searchParams);
  const historyFrom = stepHistoryFrom(from, to);
  const [profile, rows, burnWeight, timeZone] = await Promise.all([
    getHealthProfile(),
    getActivityLogs(historyFrom, to),
    getBurnWeight(),
    getHealthTimeZone(),
  ]);
  const target = stepTarget(profile);

  return (
    <>
      <HealthHeader
        title={HEALTH_METRICS.steps.label}
        description={HEALTH_METRICS.steps.description}
        tabs="activity"
        actions={<HealthAddButton metric="steps" />}
      />
      <StepsDetailView
        summary={summarizeSteps(rows, from, to, target.value, historyFrom)}
        target={target}
        today={today}
        timeZone={timeZone}
        rangeLabel={rangeLabel}
        burnWeight={burnWeight}
        mergeable={mergeableStepEntries(rows, today)}
      />
    </>
  );
}
