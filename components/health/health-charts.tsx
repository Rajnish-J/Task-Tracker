"use client";

import * as React from "react";
import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { NutritionTrendChart } from "@/components/health/nutrition-trend-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  formatCompactTick,
  formatLitreTick,
  isEmptySeries,
  type DashboardDay,
  type DashboardSumKey,
} from "@/lib/health/dashboard";
import { formatIsoDate } from "@/lib/health/dates";

// The dashboard's four charts (spec 8 HT-DASH-04): calories against the
// target, the macro split, hydration and steps, one bar per day of the range.
// The single-metric charts reuse the detail pages' NutritionTrendChart, so a
// day looks the same on the dashboard and on its page. Data comes from the
// server page (getHealthDashboardData); nothing is fetched here.

// Protein, carbs and fat differ in both hue and lightness (red, yellow, blue)
// so the stack stays readable with red-green colour blindness and in dark mode.
const MACRO_CONFIG = {
  protein: {
    label: "Protein",
    theme: { light: "oklch(0.577 0.245 27.325)", dark: "oklch(0.704 0.191 22.216)" },
  },
  carbs: {
    label: "Carbs",
    theme: { light: "oklch(0.795 0.184 86.047)", dark: "oklch(0.852 0.199 91.936)" },
  },
  fat: {
    label: "Fat",
    theme: { light: "oklch(0.546 0.245 262.881)", dark: "oklch(0.707 0.165 254.624)" },
  },
} satisfies ChartConfig;

const grams = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

function ChartCard({
  title,
  description,
  empty,
  children,
}: {
  title: string;
  description: string;
  empty: boolean;
  children: React.ReactNode;
}) {
  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-dashed text-sm text-muted-foreground sm:h-72">
            <BarChart3 className="size-5" aria-hidden />
            No data for this range
          </div>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

function MacroChart({ days }: { days: readonly DashboardDay[] }) {
  const data = React.useMemo(
    () => days.map((day) => ({ date: day.date, protein: day.protein, carbs: day.carbs, fat: day.fat })),
    [days],
  );
  return (
    <ChartContainer config={MACRO_CONFIG} className="aspect-auto h-64 w-full sm:h-72">
      <BarChart data={data} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={20}
          interval="preserveStartEnd"
          tickFormatter={(value: string) => formatIsoDate(value)}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={48}
          tickMargin={4}
          tickFormatter={(value: number) => `${formatCompactTick(value)} g`}
        />
        <ChartTooltip
          cursor={{ fillOpacity: 0.15 }}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const date = payload?.[0]?.payload?.date as string | undefined;
                return date ? formatIsoDate(date, { withYear: true }) : "";
              }}
              formatter={(value, name) => (
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="text-muted-foreground">{MACRO_CONFIG[name as keyof typeof MACRO_CONFIG]?.label ?? name}</span>
                  <span className="font-mono font-medium tabular-nums">{grams.format(Number(value))} g</span>
                </div>
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar dataKey="protein" stackId="macros" fill="var(--color-protein)" maxBarSize={40} isAnimationActive={false} />
        <Bar dataKey="carbs" stackId="macros" fill="var(--color-carbs)" maxBarSize={40} isAnimationActive={false} />
        <Bar
          dataKey="fat"
          stackId="macros"
          fill="var(--color-fat)"
          radius={[4, 4, 0, 0]}
          maxBarSize={40}
          isAnimationActive={false}
        />
      </BarChart>
    </ChartContainer>
  );
}

function seriesOf(days: readonly DashboardDay[], key: DashboardSumKey) {
  return days.map((day) => ({ date: day.date, value: day[key] }));
}

export function HealthDashboardCharts({
  days,
  calorieTarget,
  waterTargetMl,
  stepTarget,
}: {
  days: DashboardDay[];
  calorieTarget: number | null;
  waterTargetMl: number;
  stepTarget: number;
}) {
  return (
    <section aria-label="Charts" className="grid gap-4 lg:grid-cols-2">
      <ChartCard
        title="Calories"
        description={calorieTarget === null ? "Intake per day" : "Intake per day against your target"}
        empty={isEmptySeries(days, ["calories"])}
      >
        <NutritionTrendChart
          series={seriesOf(days, "calories")}
          average={null}
          target={calorieTarget}
          kind="target"
          overIsBad
          unit="kcal"
          label="Calories"
          accent="amber"
          formatTick={formatCompactTick}
        />
      </ChartCard>
      <ChartCard
        title="Macros"
        description="Protein, carbs and fat per day"
        empty={isEmptySeries(days, ["protein", "carbs", "fat"])}
      >
        <MacroChart days={days} />
      </ChartCard>
      <ChartCard title="Hydration" description="Water per day against your target" empty={isEmptySeries(days, ["waterMl"])}>
        <NutritionTrendChart
          series={seriesOf(days, "waterMl")}
          average={null}
          target={waterTargetMl}
          kind="target"
          overIsBad={false}
          unit="ml"
          label="Water"
          accent="sky"
          formatTick={formatLitreTick}
        />
      </ChartCard>
      <ChartCard title="Steps" description="Steps per day against your target" empty={isEmptySeries(days, ["steps"])}>
        <NutritionTrendChart
          series={seriesOf(days, "steps")}
          average={null}
          target={stepTarget}
          kind="target"
          overIsBad={false}
          unit="steps"
          label="Steps"
          accent="violet"
          formatTick={formatCompactTick}
        />
      </ChartCard>
    </section>
  );
}
