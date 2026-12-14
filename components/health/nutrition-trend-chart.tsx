"use client";

import * as React from "react";
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { formatIsoDate } from "@/lib/health/dates";
import { isWholeUnit, type HealthAccent } from "@/lib/health/metrics";
import type { DailyValue } from "@/lib/health/nutrition";

// Daily bars for one nutrient (or water in ml, or steps) with the target (or limit) as a dashed line and,
// for ranges of 14 days or more, a 7-day moving average (spec 5 HT-NUTRI-03).
// Days past a target that shouldn't be exceeded are drawn in rose; a limit
// also shades everything above it.

// Tailwind 500 / 400 shades, matching each metric's accent.
const ACCENT_COLORS: Partial<Record<HealthAccent, { light: string; dark: string }>> = {
  amber: { light: "oklch(0.769 0.188 70.08)", dark: "oklch(0.828 0.189 84.429)" },
  yellow: { light: "oklch(0.795 0.184 86.047)", dark: "oklch(0.852 0.199 91.936)" },
  pink: { light: "oklch(0.656 0.241 354.308)", dark: "oklch(0.718 0.202 349.761)" },
  red: { light: "oklch(0.637 0.237 25.331)", dark: "oklch(0.704 0.191 22.216)" },
  orange: { light: "oklch(0.705 0.213 47.604)", dark: "oklch(0.75 0.183 55.934)" },
  lime: { light: "oklch(0.648 0.2 131.684)", dark: "oklch(0.841 0.238 128.85)" },
  teal: { light: "oklch(0.704 0.14 182.503)", dark: "oklch(0.777 0.152 181.912)" },
  sky: { light: "oklch(0.685 0.169 237.323)", dark: "oklch(0.746 0.16 232.661)" },
  violet: { light: "oklch(0.606 0.25 292.717)", dark: "oklch(0.702 0.183 293.541)" },
  indigo: { light: "oklch(0.585 0.233 277.117)", dark: "oklch(0.673 0.182 276.935)" },
};
const ROSE = { light: "oklch(0.645 0.246 16.439)", dark: "oklch(0.712 0.194 13.428)" };
const AVERAGE = { light: "oklch(0.551 0.027 264.364)", dark: "oklch(0.707 0.022 261.325)" };

export function NutritionTrendChart({
  series,
  average,
  target,
  kind,
  overIsBad,
  unit,
  label,
  accent,
  highlightDate = null,
  formatTick,
}: {
  series: DailyValue[];
  // 7-day moving average aligned with `series`, or null to hide it.
  average: DailyValue[] | null;
  target: number | null;
  kind: "target" | "limit";
  overIsBad: boolean;
  unit: string;
  label: string;
  accent: HealthAccent;
  // A day drawn at full strength while the rest are dimmed (the steps page's
  // best day).
  highlightDate?: string | null;
  // Y-axis tick labels (e.g. "1.2k", "2 L"); values and tooltips keep `unit`.
  formatTick?: (value: number) => string;
}) {
  const config = React.useMemo(
    () =>
      ({
        value: { label, theme: ACCENT_COLORS[accent] ?? ACCENT_COLORS.amber! },
        over: { label: `${label} (over)`, theme: ROSE },
        average: { label: "7-day average", theme: AVERAGE },
      }) satisfies ChartConfig,
    [accent, label],
  );

  const data = React.useMemo(() => {
    const avg = new Map(average?.map((point) => [point.date, point.value]) ?? []);
    return series.map((point) => ({
      date: point.date,
      value: point.value,
      average: avg.get(point.date) ?? null,
      over: target !== null && overIsBad && point.value > target,
    }));
  }, [series, average, target, overIsBad]);

  const max = Math.max(target ?? 0, ...series.map((point) => point.value));
  const yMax = max > 0 ? Math.ceil(max * 1.15) : unit === "kcal" ? 500 : 10;
  const decimals = isWholeUnit(unit) ? 0 : 1;
  const format = (value: number) =>
    new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals }).format(value);

  return (
    <ChartContainer config={config} className="aspect-auto h-64 w-full sm:h-72">
      <ComposedChart data={data} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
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
          domain={[0, yMax]}
          tickLine={false}
          axisLine={false}
          width={48}
          tickMargin={4}
          tickFormatter={(value: number) => (formatTick ?? format)(value)}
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
                  <span className="text-muted-foreground">{name === "average" ? "7-day average" : label}</span>
                  <span className="font-mono font-medium tabular-nums">
                    {format(Number(value))} {unit}
                  </span>
                </div>
              )}
            />
          }
        />
        {kind === "limit" && target !== null ? (
          <ReferenceArea y1={target} y2={yMax} fill="var(--color-over)" fillOpacity={0.08} ifOverflow="hidden" />
        ) : null}
        <Bar dataKey="value" radius={[4, 4, 0, 0]} maxBarSize={40} isAnimationActive={false}>
          {data.map((point) => (
            <Cell
              key={point.date}
              fill={point.over ? "var(--color-over)" : "var(--color-value)"}
              fillOpacity={highlightDate && point.date !== highlightDate ? 0.55 : 1}
            />
          ))}
        </Bar>
        {average ? (
          <Line
            dataKey="average"
            type="monotone"
            stroke="var(--color-average)"
            strokeWidth={1.75}
            strokeDasharray="4 3"
            dot={false}
            isAnimationActive={false}
          />
        ) : null}
        {target !== null ? (
          <ReferenceLine
            y={target}
            stroke={kind === "limit" ? "var(--color-over)" : "var(--color-emerald-500, #10b981)"}
            strokeDasharray="6 4"
            ifOverflow="extendDomain"
            label={{
              value: `${kind === "limit" ? "Limit" : "Target"} ${format(target)} ${unit}`,
              position: "insideTopRight",
              fontSize: 11,
              fill: "currentColor",
            }}
          />
        ) : null}
      </ComposedChart>
    </ChartContainer>
  );
}
