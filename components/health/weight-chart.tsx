"use client";

import * as React from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatIsoDate } from "@/lib/health/dates";
import type { WeightPoint } from "@/lib/health/progress";

const chartConfig = {
  weight: { label: "Weight", theme: { light: "oklch(0.645 0.246 16.439)", dark: "oklch(0.712 0.194 13.428)" } },
  average: { label: "7-day average", theme: { light: "oklch(0.551 0.027 264.364)", dark: "oklch(0.707 0.022 261.325)" } },
} satisfies ChartConfig;

// Weight line with an optional 7-day moving average and the target as a
// reference line. A single weigh-in renders as a dot (Recharts draws no line
// segment for one point).
export function WeightChart({
  points,
  average,
  targetWeightKg,
  showAverage,
}: {
  points: WeightPoint[];
  average: WeightPoint[];
  targetWeightKg: number | null;
  showAverage: boolean;
}) {
  const data = React.useMemo(() => {
    const avgByDate = new Map(average.map((point) => [point.date, point.weightKg]));
    return points.map((point) => ({
      date: point.date,
      weight: point.weightKg,
      average: avgByDate.get(point.date) ?? null,
    }));
  }, [points, average]);

  // Keep the target line in view even when the range never gets near it.
  const domain = React.useMemo<[number, number]>(() => {
    const values = points.map((point) => point.weightKg);
    if (targetWeightKg !== null) values.push(targetWeightKg);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = Math.max(0.5, (max - min) * 0.15);
    return [Math.floor((min - pad) * 2) / 2, Math.ceil((max + pad) * 2) / 2];
  }, [points, targetWeightKg]);

  const single = points.length === 1;

  return (
    <ChartContainer config={chartConfig} className="aspect-auto h-64 w-full sm:h-72">
      <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="date"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={24}
          tickFormatter={(value: string) => formatIsoDate(value)}
          padding={single ? { left: 40, right: 40 } : { left: 8, right: 8 }}
        />
        <YAxis
          domain={domain}
          tickLine={false}
          axisLine={false}
          width={44}
          tickMargin={4}
          tickFormatter={(value: number) => `${value}`}
          unit=" kg"
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              labelFormatter={(_, payload) => {
                const date = payload?.[0]?.payload?.date as string | undefined;
                return date ? formatIsoDate(date, { withYear: true }) : "";
              }}
              formatter={(value, name) => (
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="text-muted-foreground">{chartConfig[name as keyof typeof chartConfig]?.label}</span>
                  <span className="font-mono font-medium tabular-nums">{Number(value).toFixed(1)} kg</span>
                </div>
              )}
            />
          }
        />
        {targetWeightKg !== null ? (
          <ReferenceLine
            y={targetWeightKg}
            stroke="var(--color-emerald-500, #10b981)"
            strokeDasharray="6 4"
            ifOverflow="extendDomain"
            label={{ value: `Target ${targetWeightKg} kg`, position: "insideTopRight", fontSize: 11, fill: "currentColor" }}
          />
        ) : null}
        {showAverage && !single ? (
          <Line
            dataKey="average"
            type="monotone"
            stroke="var(--color-average)"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            dot={false}
            isAnimationActive={false}
          />
        ) : null}
        <Line
          dataKey="weight"
          type="monotone"
          stroke="var(--color-weight)"
          strokeWidth={2}
          dot={{ r: single ? 5 : 3, fill: "var(--color-weight)", strokeWidth: 0 }}
          activeDot={{ r: 5 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ChartContainer>
  );
}
