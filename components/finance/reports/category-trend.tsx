"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { shortMonthLabel, type CategoryKind, type CategoryTrend as Trend, type TrendPoint } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// Category trend (spec 10 FT-REPORT-04): stacked bars of the top 5 categories
// per month, the rest as one grey "Other" slice so each bar is the month's
// total. Clicking a category in the key shows only that category; clicking it
// again brings the others back. Colours are validated for colour-blind
// readers in light and dark.

// The same colours as Tailwind classes, for the key outside the chart.
const SWATCH = [
  "bg-[#2a6fdb] dark:bg-[#5b9cf5]",
  "bg-[#c96a12] dark:bg-[#d9791f]",
  "bg-[#1f8a5b] dark:bg-[#3fb883]",
  "bg-[#8a4fd0] dark:bg-[#b184ea]",
  "bg-[#c2417a] dark:bg-[#e271a3]",
];

const COLORS = [
  { light: "#2a6fdb", dark: "#5b9cf5" },
  { light: "#c96a12", dark: "#d9791f" },
  { light: "#1f8a5b", dark: "#3fb883" },
  { light: "#8a4fd0", dark: "#b184ea" },
  { light: "#c2417a", dark: "#e271a3" },
];

function ChartTip({
  active,
  payload,
  trend,
  selected,
}: {
  active?: boolean;
  payload?: { payload: TrendPoint }[];
  trend: Trend;
  selected: string | null;
}) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const visible = trend.series.filter((s) => selected === null || s.key === selected);
  return (
    <div className="grid min-w-44 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <p className="font-medium">{formatMonth(point.month)}</p>
      {visible.map((s) => (
        <p key={s.key} className="flex justify-between gap-4 tabular-nums">
          <span className="text-muted-foreground">{s.name}</span>
          <span className="font-medium">{formatMoney(point[s.key] as number)}</span>
        </p>
      ))}
      {selected === null && point.other > 0 ? (
        <p className="flex justify-between gap-4 tabular-nums">
          <span className="text-muted-foreground">Other</span>
          <span className="font-medium">{formatMoney(point.other)}</span>
        </p>
      ) : null}
      {selected === null ? (
        <p className="flex justify-between gap-4 border-t pt-1.5 tabular-nums">
          <span className="text-muted-foreground">Total</span>
          <span className="font-medium">{formatMoney(point.total)}</span>
        </p>
      ) : null}
    </div>
  );
}

export function CategoryTrend({ trend, kind }: { trend: Trend; kind: CategoryKind }) {
  const [selected, setSelected] = React.useState<string | null>(null);
  // The tab changed under us: forget a selection that no longer exists.
  const active = trend.series.some((s) => s.key === selected) ? selected : null;

  if (trend.series.length === 0) return null;

  const config: ChartConfig = {
    other: { label: "Other", color: "var(--muted-foreground)" },
    ...Object.fromEntries(trend.series.map((s, i) => [s.key, { label: s.name, theme: COLORS[i % COLORS.length] }])),
  };
  const word = kind === "expense" ? "Spending" : "Income";

  return (
    <div>
      <h3 className="mb-1 text-sm font-medium">{word} by month, top categories</h3>
      <div role="group" aria-label="Filter the trend by category" className="mb-2 flex flex-wrap gap-1.5">
        {trend.series.map((s, i) => (
          <button
            key={s.key}
            type="button"
            aria-pressed={active === s.key}
            onClick={() => setSelected(active === s.key ? null : s.key)}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active === s.key ? "border-foreground bg-muted" : "hover:bg-muted",
              active !== null && active !== s.key && "opacity-60",
            )}
          >
            <span aria-hidden className={cn("size-2.5 rounded-sm", SWATCH[i % SWATCH.length])} />
            {s.name}
            {s.archived ? <span className="text-[10px] text-muted-foreground">(archived)</span> : null}
          </button>
        ))}
      </div>
      <ChartContainer
        config={config}
        role="img"
        aria-label={`${word} per month for the top ${trend.series.length} categories: ${trend.series.map((s) => s.name).join(", ")}.`}
        className="aspect-auto h-60 w-full"
      >
        <BarChart data={trend.points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="month"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={16}
            tickFormatter={(value: MonthKey) => shortMonthLabel(value)}
          />
          <YAxis
            width={48}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => formatMoney(value, { compact: true })}
          />
          <ChartTooltip cursor={{ fillOpacity: 0.08 }} content={<ChartTip trend={trend} selected={active} />} />
          {trend.series
            .filter((s) => active === null || s.key === active)
            .map((s) => (
              <Bar key={s.key} dataKey={s.key} stackId="a" fill={`var(--color-${s.key})`} maxBarSize={28} isAnimationActive={false} />
            ))}
          {active === null ? (
            <Bar dataKey="other" stackId="a" fill="var(--color-other)" fillOpacity={0.45} maxBarSize={28} isAnimationActive={false} />
          ) : null}
        </BarChart>
      </ChartContainer>

      <table className="sr-only">
        <caption>{word} per month by category</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            {trend.series.map((s) => (
              <th key={s.key} scope="col">
                {s.name}
              </th>
            ))}
            <th scope="col">Other</th>
            <th scope="col">Total</th>
          </tr>
        </thead>
        <tbody>
          {trend.points.map((point) => (
            <tr key={point.month}>
              <th scope="row">{formatMonth(point.month)}</th>
              {trend.series.map((s) => (
                <td key={s.key}>{formatMoney(point[s.key] as number)}</td>
              ))}
              <td>{formatMoney(point.other)}</td>
              <td>{formatMoney(point.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
