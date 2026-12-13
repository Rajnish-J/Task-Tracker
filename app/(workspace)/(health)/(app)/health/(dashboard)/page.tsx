import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Plus } from "lucide-react";

import { ActivityLogDialog } from "@/components/health/activity-log-dialog";
import { HealthAddChooser } from "@/components/health/health-add-chooser";
import { HealthAddDialogs } from "@/components/health/health-add-dialogs";
import { GoalProgressCard } from "@/components/health/goal-progress-card";
import { HealthDashboardCharts } from "@/components/health/health-charts";
import { HealthDashboardCards } from "@/components/health/health-dashboard-cards";
import { HealthDashboardEmpty } from "@/components/health/health-dashboard-empty";
import { HealthDashboardViews } from "@/components/health/health-dashboard-views";
import { HealthHeader } from "@/components/health/health-header";
import { HealthInsights } from "@/components/health/health-insights";
import { HealthRecentActivity } from "@/components/health/health-recent-activity";
import { HealthRangeSummary } from "@/components/health/health-range-summary";
import { WaterQuickAddPopover } from "@/components/health/water-quick-add";
import { Button } from "@/components/ui/button";
import { HEALTH_PROFILE_DEFAULTS, type HealthGoal } from "@/lib/health/constants";
import { dashboardCards } from "@/lib/health/dashboard-cards";
import { HEALTH_DASHBOARD_VIEW_COOKIE, parseHealthDashboardView } from "@/lib/health/dashboard-view";
import {
  getBurnWeight,
  getDailyInsightTotals,
  getHealthDashboardData,
  getHealthProfile,
  getHealthRecentActivity,
  getLatestBodyMetric,
  getRecentFoods,
  getWeightHistory,
} from "@/lib/health/data";
import { addDaysIso } from "@/lib/health/dates";
import { buildInsights, goalProgress, INSIGHT_WINDOW_DAYS } from "@/lib/health/progress";
import { parseHealthRange } from "@/lib/health/range";
import { getHealthTimeZone, getHealthToday } from "@/lib/health/today";
import { toPrefill } from "@/lib/health/view-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dashboard" };

export default async function HealthDashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { range } = parseHealthRange((await searchParams).range);
  const today = await getHealthToday();
  const view = parseHealthDashboardView((await cookies()).get(HEALTH_DASHBOARD_VIEW_COOKIE)?.value);
  const insightFrom = addDaysIso(today, -(INSIGHT_WINDOW_DAYS - 1));
  const [data, profile, history, latest, daily, burnWeight, recentFoods, recent, timeZone] = await Promise.all([
    getHealthDashboardData(range),
    getHealthProfile(),
    getWeightHistory(),
    getLatestBodyMetric(),
    getDailyInsightTotals(insightFrom, today),
    getBurnWeight(),
    getRecentFoods(),
    getHealthRecentActivity(today),
    getHealthTimeZone(),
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

  const addButton = (label: string) => (
    <Button type="button" variant="outline" size="icon-sm" aria-label={label} className="bg-background/80">
      <Plus />
    </Button>
  );

  const empty = <HealthDashboardEmpty rangeLabel={data.range.label} />;

  return (
    <>
      <HealthHeader
        title="Dashboard"
        description="Your nutrition, hydration, activity and weight at a glance."
        actions={<HealthAddChooser />}
      />
      <HealthDashboardViews
        initialView={view}
        summary={<HealthRangeSummary range={data.range} />}
        dashboard={
          <>
            <div className="grid gap-4 lg:grid-cols-5">
              <div className="lg:col-span-3">
                <GoalProgressCard progress={progress} today={today} latest={toPrefill(latest)} />
              </div>
              <div className="lg:col-span-2">
                <HealthInsights insights={insights} windowDays={INSIGHT_WINDOW_DAYS} />
              </div>
            </div>
            <div className="mt-4">
              {data.hasLogs ? (
                <HealthDashboardCharts
                  days={data.days}
                  calorieTarget={data.targets.calories?.value ?? null}
                  waterTargetMl={data.targets.water.value}
                  stepTarget={data.targets.steps.value}
                />
              ) : (
                empty
              )}
            </div>
            <div className="mt-6">
              <HealthRecentActivity recent={recent} range={range} today={today} timeZone={timeZone} />
            </div>
          </>
        }
        cards={
          data.hasLogs ? (
            <HealthDashboardCards
              cards={dashboardCards(data)}
              range={range}
              actions={{
                water: <WaterQuickAddPopover />,
                steps: <ActivityLogDialog today={today} burnWeight={burnWeight} mode="steps" trigger={addButton("Add steps")} />,
                activity: (
                  <ActivityLogDialog today={today} burnWeight={burnWeight} mode="workout" trigger={addButton("Add workout")} />
                ),
              }}
            />
          ) : (
            empty
          )
        }
      />
      <HealthAddDialogs today={today} burnWeight={burnWeight} recentFoods={recentFoods} latestWeighIn={toPrefill(latest)} />
    </>
  );
}
