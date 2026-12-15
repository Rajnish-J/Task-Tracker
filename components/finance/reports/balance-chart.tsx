"use client";

import * as React from "react";
import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/finance/money";
import { formatDayMonth, formatMonth, monthYear, type MonthKey } from "@/lib/finance/month";
import { shortMonthLabel, type BalancePoint, type BalanceSeries } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// Balance over time (spec 10 FT-REPORT-03): the closing balance per month as a
// line, with an optional stacked area per account. Months holding a balance
// adjustment get a ringed marker and the tooltip explains it. A zero line is
// drawn whenever the balance dips below it. Account colours cycle through a
// palette validated for colour-blind readers in light and dark.

const ACCOUNT_COLORS = [
  { light: "#2a6fdb", dark: "#5b9cf5" },
  { light: "#c96a12", dark: "#d9791f" },
  { light: "#1f8a5b", dark: "#3fb883" },
  { light: "#8a4fd0", dark: "#b184ea" },
  { light: "#b8860b", dark: "#d9a93a" },
  { light: "#c2417a", dark: "#e271a3" },
];

type Mode = "total" | "accounts";

function ChartTip({
  active,
  payload,
  series,
  names,
}: {
  active?: boolean;
  payload?: { payload: BalancePoint }[];
  series: BalanceSeries[];
  names: Record<string, string>;
}) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <div className="grid min-w-48 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <p className="font-medium">{formatMonth(point.month)}</p>
      <p className="flex justify-between gap-4 tabular-nums">
        <span className="text-muted-foreground">Balance</span>
        <span className={cn("font-medium", point.total < 0 && "text-destructive")}>{formatMoney(point.total)}</span>
      </p>
      {series.length > 1
        ? series.map((entry) => (
            <p key={entry.key} className="flex justify-between gap-4 tabular-nums">
              <span className="text-muted-foreground">{entry.name}</span>
              <span>{formatMoney(point[entry.key] as number)}</span>
            </p>
          ))
        : null}
      {point.adjustments.map((adjustment, index) => (
        <p key={index} className="border-t pt-1.5 text-[11px] text-muted-foreground">
          Balance adjustment {formatMoney(adjustment.amountMinor, { sign: true })} on{" "}
          {formatDayMonth(adjustment.occurredOn)} {monthYear(point.month).year}
          {series.length > 1 ? ` (${names[adjustment.accountId] ?? "account"})` : ""}
        </p>
      ))}
    </div>
  );
}

export function BalanceChart({ points, series }: { points: BalancePoint[]; series: BalanceSeries[] }) {
  const [mode, setMode] = React.useState<Mode>("total");
  if (points.length === 0) return null;

  const canSplit = series.length > 1;
  const showAreas = canSplit && mode === "accounts";
  const names = Object.fromEntries(series.map((entry) => [entry.accountId, entry.name]));
  const config: ChartConfig = {
    total: { label: "Total balance", color: "var(--foreground)" },
    ...Object.fromEntries(
      series.map((entry, index) => [
        entry.key,
        { label: entry.name, theme: ACCOUNT_COLORS[index % ACCOUNT_COLORS.length] },
      ]),
    ),
  };
  const dips = points.some((p) => p.total < 0 || series.some((s) => (p[s.key] as number) < 0));
  const hasAdjustments = points.some((p) => p.adjustments.length > 0);
  const last = points[points.length - 1];
  const label = `Closing balance by month, ${formatMonth(points[0].month)} to ${formatMonth(last.month)}. Now ${formatMoney(last.total)}.`;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Balance over time</CardTitle>
        <CardDescription>
          The closing balance of each month{hasAdjustments ? "; ringed points include a balance adjustment" : ""}.
        </CardDescription>
        {canSplit ? (
          <CardAction>
            <div role="group" aria-label="Balance view" className="flex gap-1 rounded-lg border p-1">
              {(["total", "accounts"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  onClick={() => setMode(value)}
                  className={cn(
                    "h-6 rounded-md px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    mode === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted",
                  )}
                >
                  {value === "total" ? "Total" : "By account"}
                </button>
              ))}
            </div>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent>
        <ChartContainer config={config} role="img" aria-label={label} className="aspect-auto h-64 w-full">
          <ComposedChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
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
            {dips ? <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.7} /> : null}
            <ChartTooltip content={<ChartTip series={series} names={names} />} />
            {showAreas ? <ChartLegend content={<ChartLegendContent />} /> : null}
            {showAreas
              ? series.map((entry) => (
                  <Area
                    key={entry.key}
                    dataKey={entry.key}
                    type="monotone"
                    stackId="accounts"
                    stroke={`var(--color-${entry.key})`}
                    fill={`var(--color-${entry.key})`}
                    fillOpacity={0.35}
                    isAnimationActive={false}
                  />
                ))
              : null}
            <Line
              dataKey="total"
              type="monotone"
              stroke="var(--color-total)"
              strokeWidth={2}
              isAnimationActive={false}
              dot={(props: { cx?: number; cy?: number; index?: number; payload?: BalancePoint }) => {
                const { cx, cy, index, payload } = props;
                if (cx === undefined || cy === undefined) return <g key={index} />;
                const adjusted = (payload?.adjustments.length ?? 0) > 0;
                return adjusted ? (
                  <g key={index}>
                    <circle cx={cx} cy={cy} r={7} fill="none" stroke="var(--color-total)" strokeWidth={2} />
                    <circle cx={cx} cy={cy} r={3} fill="var(--color-total)" />
                  </g>
                ) : (
                  <circle key={index} cx={cx} cy={cy} r={2.5} fill="var(--color-total)" />
                );
              }}
              activeDot={{ r: 5 }}
            />
          </ComposedChart>
        </ChartContainer>

        <table className="sr-only">
          <caption>Closing balance by month</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Total</th>
              {series.length > 1
                ? series.map((entry) => (
                    <th key={entry.key} scope="col">
                      {entry.name}
                    </th>
                  ))
                : null}
              <th scope="col">Adjustments</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.month}>
                <th scope="row">{formatMonth(point.month)}</th>
                <td>{formatMoney(point.total)}</td>
                {series.length > 1 ? series.map((entry) => <td key={entry.key}>{formatMoney(point[entry.key] as number)}</td>) : null}
                <td>
                  {point.adjustments.length === 0
                    ? "None"
                    : point.adjustments
                        .map((a) => `${formatMoney(a.amountMinor, { sign: true })} on ${formatDayMonth(a.occurredOn)}`)
                        .join(", ")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
