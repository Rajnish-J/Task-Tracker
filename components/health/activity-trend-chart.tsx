"use client";

import * as React from "react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import type { ActivityDayPoint } from "@/lib/health/activity";
import { formatIsoDate } from "@/lib/health/dates";

// Workouts per day (spec 7 HT-ACT-04): estimated kcal burned as bars on the
// left axis and active minutes as a line on the right axis.

const config = {
  burned: {
    label: "Estimated burn",
    theme: { light: "oklch(0.585 0.233 277.117)", dark: "oklch(0.673 0.182 276.935)" },
  },
  minutes: {
    label: "Active minutes",
    theme: { light: "oklch(0.696 0.17 162.48)", dark: "oklch(0.765 0.177 163.223)" },
  },
} satisfies ChartConfig;

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function ActivityTrendChart({ series }: { series: ActivityDayPoint[] }) {
  const maxBurn = Math.max(0, ...series.map((point) => point.burned));
  const maxMinutes = Math.max(0, ...series.map((point) => point.minutes));

  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full sm:h-72">
      <ComposedChart data={series} margin={{ top: 16, right: 4, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={20}
          tickFormatter={(value: string) => formatIsoDate(value)}
        />
        <YAxis
          yAxisId="kcal"
          domain={[0, maxBurn > 0 ? Math.ceil(maxBurn * 1.15) : 500]}
          tickLine={false}
          axisLine={false}
          width={48}
          tickMargin={4}
          tickFormatter={(value: number) => whole.format(value)}
        />
        <YAxis
          yAxisId="min"
          orientation="right"
          domain={[0, maxMinutes > 0 ? Math.ceil(maxMinutes * 1.15) : 60]}
          tickLine={false}
          axisLine={false}
          width={40}
          tickMargin={4}
          tickFormatter={(value: number) => `${whole.format(value)}m`}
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
                  <span className="text-muted-foreground">{name === "minutes" ? "Active minutes" : "Estimated burn"}</span>
                  <span className="font-mono font-medium tabular-nums">
                    {whole.format(Number(value))} {name === "minutes" ? "min" : "kcal"}
                  </span>
                </div>
              )}
            />
          }
        />
        <ChartLegend content={<ChartLegendContent />} />
        <Bar
          yAxisId="kcal"
          dataKey="burned"
          fill="var(--color-burned)"
          radius={[4, 4, 0, 0]}
          maxBarSize={40}
          isAnimationActive={false}
        />
        <Line
          yAxisId="min"
          dataKey="minutes"
          type="monotone"
          stroke="var(--color-minutes)"
          strokeWidth={2}
          dot={series.length <= 14}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ChartContainer>
  );
}
