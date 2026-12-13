import type { Metadata } from "next";
import { Gauge } from "lucide-react";

import { GoalProgressCard } from "@/components/health/goal-progress-card";
import { HealthHeader } from "@/components/health/health-header";
import { HealthInsights } from "@/components/health/health-insights";
import { HealthRangeSummary } from "@/components/health/health-range-summary";
import { HealthRangePending } from "@/components/health/health-range-transition";
import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";
import { StepsSummaryCard } from "@/components/health/steps-summary-card";
import { WaterSummaryCard } from "@/components/health/water-summary-card";
import { WorkoutsSummaryCard } from "@/components/health/workouts-summary-card";
import { stepHistoryFrom, stepTarget, summarizeActivity, summarizeSteps } from "@/lib/health/activity";
import { HEALTH_PROFILE_DEFAULTS, type HealthGoal } from "@/lib/health/constants";
import {
  getActivityLogs,
  getBurnWeight,
  getDailyInsightTotals,
  getHealthProfile,
  getLatestBodyMetric,
  getWaterLogs,
  getWeightHistory,
} from "@/lib/health/data";
import { addDaysIso } from "@/lib/health/dates";
import { buildInsights, goalProgress, INSIGHT_WINDOW_DAYS } from "@/lib/health/progress";
import { parseHealthRange, resolveHealthRange } from "@/lib/health/range";
import { getHealthToday } from "@/lib/health/today";
import { toPrefill } from "@/lib/health/view-data";
import { summarizeWater, waterTarget } from "@/lib/health/water";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dashboard" };

export default async function HealthDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { range } = parseHealthRange((await searchParams).range);
  const today = await getHealthToday();
  const insightFrom = addDaysIso(today, -(INSIGHT_WINDOW_DAYS - 1));
  const resolved = resolveHealthRange(range, today);
  const { from, to } = resolved;
  const activityFrom = stepHistoryFrom(from, to);
  const [profile, history, latest, daily, water, activity, burnWeight] = await Promise.all([
    getHealthProfile(),
    getWeightHistory(),
    getLatestBodyMetric(),
    getDailyInsightTotals(insightFrom, today),
    getWaterLogs(from, to),
    getActivityLogs(activityFrom, to),
    getBurnWeight(),
  ]);
  const hydration = waterTarget(profile);
  const steps = stepTarget(profile);

  const progress = goalProgress(
    {
      goal: (profile?.goal ?? HEALTH_PROFILE_DEFAULTS.goal) as HealthGoal,
      targetWeightKg: profile?.targetWeightKg ?? null,
      weeklyRateKg: profile?.weeklyRateKg ?? HEALTH_PROFILE_DEFAULTS.weeklyRateKg,
    },
    history,
  );
  const insights = buildInsights(daily, {
    calorieTarget: profile?.calorieTarget ?? null,
    stepTarget: profile?.stepTarget ?? HEALTH_PROFILE_DEFAULTS.stepTarget,
    waterTargetMl: profile?.waterTargetMl ?? HEALTH_PROFILE_DEFAULTS.waterTargetMl,
  });

  return (
    <>
      <HealthHeader title="Dashboard" description="Your nutrition, hydration, activity and weight at a glance." />
      <HealthRangePending>
        <HealthRangeSummary range={resolved} className="mb-4" />
        <div className="grid gap-4 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <GoalProgressCard progress={progress} today={today} latest={toPrefill(latest)} />
          </div>
          <div className="lg:col-span-2">
            <HealthInsights insights={insights} windowDays={INSIGHT_WINDOW_DAYS} />
          </div>
        </div>
        {/* Spec 8 (HT-DASH-03) moves these cards into the dashboard card grid. */}
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <WaterSummaryCard summary={summarizeWater(water, from, to, hydration.value)} target={hydration} range={range} />
          <StepsSummaryCard
            summary={summarizeSteps(activity, from, to, steps.value, activityFrom)}
            target={steps}
            range={range}
            today={today}
            burnWeight={burnWeight}
          />
          <WorkoutsSummaryCard
            summary={summarizeActivity(activity, from, to)}
            range={range}
            today={today}
            burnWeight={burnWeight}
          />
        </div>
        <div className="mt-4">
          <HealthPagePlaceholder
            icon={Gauge}
            message="Summary cards and charts for every metric arrive in spec 8. Use the rail to open each metric page."
          />
        </div>
      </HealthRangePending>
    </>
  );
}
