"use client";

import * as React from "react";
import { BarChart3 } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Label,
  Pie,
  PieChart,
  PolarAngleAxis,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { NutritionTrendChart } from "@/components/health/nutrition-trend-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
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

// The dashboard's four charts (spec 8 HT-DASH-04), each a different form:
// calories per day as an area against the target, the range's macro split as a
// donut, the average day's water as a progress ring and steps per day as bars.
// Steps reuse the detail page's NutritionTrendChart. Data comes from the server
// page (getHealthDashboardData); nothing is fetched here.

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

const CALORIE_CONFIG = {
  value: {
    label: "Calories",
    theme: { light: "oklch(0.769 0.188 70.08)", dark: "oklch(0.828 0.189 84.429)" },
  },
  over: {
    label: "Calories (over)",
    theme: { light: "oklch(0.645 0.246 16.439)", dark: "oklch(0.712 0.194 13.428)" },
  },
} satisfies ChartConfig;

const WATER_CONFIG = {
  value: {
    label: "Water",
    theme: { light: "oklch(0.685 0.169 237.323)", dark: "oklch(0.746 0.16 232.661)" },
  },
} satisfies ChartConfig;

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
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

// The number in the middle of the donut and the ring.
function CenterText({ viewBox, value, caption }: { viewBox?: object; value: string; caption: string }) {
  if (!viewBox || !("cx" in viewBox) || !("cy" in viewBox)) return null;
  const { cx, cy } = viewBox as { cx: number; cy: number };
  return (
    <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle">
      <tspan x={cx} y={cy - 6} className="fill-foreground text-3xl font-bold">
        {value}
      </tspan>
      <tspan x={cx} y={cy + 20} className="fill-muted-foreground text-sm">
        {caption}
      </tspan>
    </text>
  );
}

function CalorieAreaChart({ days, target }: { days: readonly DashboardDay[]; target: number | null }) {
  const data = React.useMemo(() => days.map((day) => ({ date: day.date, value: day.calories })), [days]);
  const max = Math.max(target ?? 0, ...data.map((point) => point.value));
  // A dot per day on short ranges (a single day has no area to draw); over-target
  // days are always marked.
  const allDots = data.length <= 14;

  return (
    <ChartContainer config={CALORIE_CONFIG} className="aspect-auto h-64 w-full sm:h-72">
      <AreaChart data={data} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={20}
          interval="preserveStartEnd"
          padding={{ left: 8, right: 8 }}
          tickFormatter={(value: string) => formatIsoDate(value)}
        />
        <YAxis
          domain={[0, max > 0 ? Math.ceil(max * 1.15) : 500]}
          tickLine={false}
          axisLine={false}
          width={48}
          tickMargin={4}
          tickFormatter={formatCompactTick}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const date = payload?.[0]?.payload?.date as string | undefined;
                return date ? formatIsoDate(date, { withYear: true }) : "";
              }}
              formatter={(value) => (
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="text-muted-foreground">Calories</span>
                  <span className="font-mono font-medium tabular-nums">{whole.format(Number(value))} kcal</span>
                </div>
              )}
            />
          }
        />
        <Area
          dataKey="value"
          type="monotone"
          stroke="var(--color-value)"
          strokeWidth={2}
          fill="var(--color-value)"
          fillOpacity={0.2}
          isAnimationActive={false}
          dot={({ key, cx, cy, payload }) => {
            const over = target !== null && payload.value > target;
            if (!over && !allDots) return <g key={key} />;
            return <circle key={key} cx={cx} cy={cy} r={3.5} fill={over ? "var(--color-over)" : "var(--color-value)"} />;
          }}
        />
        {target !== null ? (
          <ReferenceLine
            y={target}
            stroke="var(--color-emerald-500, #10b981)"
            strokeDasharray="6 4"
            ifOverflow="extendDomain"
            label={{
              value: `Target ${whole.format(target)} kcal`,
              position: "insideTopRight",
              fontSize: 11,
              fill: "currentColor",
            }}
          />
        ) : null}
      </AreaChart>
    </ChartContainer>
  );
}

function MacroChart({ days }: { days: readonly DashboardDay[] }) {
  const data = (["protein", "carbs", "fat"] as const).map((key) => ({
    key,
    label: MACRO_CONFIG[key].label,
    grams: days.reduce((sum, day) => sum + day[key], 0),
    fill: `var(--color-${key})`,
  }));
  const total = data.reduce((sum, entry) => sum + entry.grams, 0);

  return (
    <div className="flex h-64 flex-col sm:h-72">
      <ChartContainer config={MACRO_CONFIG} className="aspect-auto min-h-0 w-full flex-1">
        <PieChart>
          <ChartTooltip
            content={
              <ChartTooltipContent
                hideLabel
                formatter={(value, name) => (
                  <div className="flex w-full items-center justify-between gap-3">
                    <span className="text-muted-foreground">{name}</span>
                    <span className="font-mono font-medium tabular-nums">{grams.format(Number(value))} g</span>
                  </div>
                )}
              />
            }
          />
          <Pie data={data} dataKey="grams" nameKey="label" innerRadius="62%" outerRadius="92%" isAnimationActive={false}>
            {data.map((entry) => (
              <Cell key={entry.key} fill={entry.fill} />
            ))}
            <Label content={({ viewBox }) => <CenterText viewBox={viewBox} value={`${whole.format(total)} g`} caption="Total" />} />
          </Pie>
        </PieChart>
      </ChartContainer>
      {/* Outside ChartContainer, so the swatches take the theme colours from its config directly. */}
      <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 pt-3 text-xs">
        {data.map((entry) => (
          <li key={entry.key} className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-[2px] bg-(--light) dark:bg-(--dark)"
              style={
                {
                  "--light": MACRO_CONFIG[entry.key].theme.light,
                  "--dark": MACRO_CONFIG[entry.key].theme.dark,
                } as React.CSSProperties
              }
            />
            <span className="text-muted-foreground">{entry.label}</span>
            <span className="font-medium tabular-nums">
              {grams.format(entry.grams)} g · {total > 0 ? Math.round((entry.grams / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function HydrationRing({ days, targetMl }: { days: readonly DashboardDay[]; targetMl: number }) {
  const average = days.reduce((sum, day) => sum + day.waterMl, 0) / days.length;
  const percent = targetMl > 0 ? Math.round((average / targetMl) * 100) : 0;

  return (
    <div className="flex h-64 flex-col sm:h-72">
      <ChartContainer config={WATER_CONFIG} className="aspect-auto min-h-0 w-full flex-1">
        <RadialBarChart
          data={[{ name: "value", value: Math.min(percent, 100) }]}
          innerRadius="70%"
          outerRadius="95%"
          startAngle={90}
          endAngle={-270}
        >
          <PolarAngleAxis type="number" domain={[0, 100]} tick={false} />
          <RadialBar dataKey="value" fill="var(--color-value)" background cornerRadius={12} isAnimationActive={false} />
          {/* The polar centre of the chart, so the text sits inside the ring. */}
          <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-3xl font-bold">
            {percent}%
          </text>
          <text x="50%" y="58%" textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-sm">
            of target
          </text>
        </RadialBarChart>
      </ChartContainer>
      <p className="pt-3 text-center text-xs text-muted-foreground">
        <span className="font-medium text-foreground tabular-nums">{formatLitreTick(average)}</span> per day · target{" "}
        {formatLitreTick(targetMl)}
      </p>
    </div>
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
        <CalorieAreaChart days={days} target={calorieTarget} />
      </ChartCard>
      <ChartCard
        title="Macros"
        description="Protein, carbs and fat split over this range"
        empty={isEmptySeries(days, ["protein", "carbs", "fat"])}
      >
        <MacroChart days={days} />
      </ChartCard>
      <ChartCard title="Hydration" description="Average water per day against your target" empty={isEmptySeries(days, ["waterMl"])}>
        <HydrationRing days={days} targetMl={waterTargetMl} />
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
