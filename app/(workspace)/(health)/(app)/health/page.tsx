import type { Metadata } from "next";
import { Gauge } from "lucide-react";

import { GoalProgressCard } from "@/components/health/goal-progress-card";
import { HealthHeader } from "@/components/health/health-header";
import { HealthInsights } from "@/components/health/health-insights";
import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";
import { HEALTH_PROFILE_DEFAULTS, type HealthGoal } from "@/lib/health/constants";
import { getDailyInsightTotals, getHealthProfile, getLatestBodyMetric, getWeightHistory } from "@/lib/health/data";
import { addDaysIso } from "@/lib/health/dates";
import { buildInsights, goalProgress, INSIGHT_WINDOW_DAYS } from "@/lib/health/progress";
import { getHealthToday } from "@/lib/health/today";
import { toPrefill } from "@/lib/health/view-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dashboard" };

export default async function HealthDashboardPage() {
  const today = await getHealthToday();
  const insightFrom = addDaysIso(today, -(INSIGHT_WINDOW_DAYS - 1));
  const [profile, history, latest, daily] = await Promise.all([
    getHealthProfile(),
    getWeightHistory(),
    getLatestBodyMetric(),
    getDailyInsightTotals(insightFrom, today),
  ]);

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
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <GoalProgressCard progress={progress} today={today} latest={toPrefill(latest)} />
        </div>
        <div className="lg:col-span-2">
          <HealthInsights insights={insights} windowDays={INSIGHT_WINDOW_DAYS} />
        </div>
      </div>
      <div className="mt-4">
        <HealthPagePlaceholder
          icon={Gauge}
          message="Summary cards and charts for every metric arrive in spec 8. Use the rail to open each metric page."
        />
      </div>
    </>
  );
}
