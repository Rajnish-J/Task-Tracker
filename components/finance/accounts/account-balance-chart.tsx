"use client";

import * as React from "react";
import Link from "next/link";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, monthName, monthYear, type MonthKey } from "@/lib/finance/month";
import { cn } from "@/lib/utils";

// One account's balance over time (spec 7 FT-ACCT-04): the closing of each
// month as a single line. One series, so no legend and no second axis; the
// line wears the blue validated for the Overview trend. A table with the same
// figures is there for screen readers.

const CONFIG = {
  closing: { label: "Balance", theme: { light: "#2a6fdb", dark: "#5b9cf5" } },
} satisfies ChartConfig;

export type BalancePoint = { month: MonthKey; closing: number };

function tickLabel(month: MonthKey, showYear: boolean): string {
  const { year, month: number } = monthYear(month);
  return showYear && number === 1 ? `${monthName(number)} ${year}` : monthName(number);
}

function BalanceTooltip({ active, payload }: { active?: boolean; payload?: { payload: BalancePoint }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <div className="grid min-w-36 gap-1 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <p className="font-medium">{formatMonth(point.month)}</p>
      <p className="flex justify-between gap-4 tabular-nums">
        <span className="text-muted-foreground">Closing</span>
        <span className="font-medium">{formatMoney(point.closing)}</span>
      </p>
    </div>
  );
}

function RangeLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? "true" : undefined}
      className={cn(
        "rounded-md px-2 py-1 text-xs outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60",
      )}
    >
      {children}
    </Link>
  );
}

export function AccountBalanceChart({
  points,
  range,
  hrefs,
}: {
  points: BalancePoint[];
  range: "12m" | "all";
  hrefs: { "12m": string; all: string };
}) {
  if (points.length === 0) return null;
  const first = points[0];
  const last = points[points.length - 1];
  const spansYears = first.month.slice(0, 4) !== last.month.slice(0, 4);
  const summary = `Month-end balance from ${formatMonth(first.month)} to ${formatMonth(last.month)}. ${formatMonth(last.month)}: ${formatMoney(last.closing)}.`;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Balance over time</CardTitle>
        <CardDescription>The balance this account closed each month at.</CardDescription>
        <CardAction className="flex gap-1">
          <RangeLink href={hrefs["12m"]} active={range === "12m"}>
            12 months
          </RangeLink>
          <RangeLink href={hrefs.all} active={range === "all"}>
            All time
          </RangeLink>
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer config={CONFIG} role="img" aria-label={summary} className="aspect-auto h-56 w-full">
          <LineChart data={points} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="month"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={16}
              tickFormatter={(value: MonthKey) => tickLabel(value, spansYears)}
            />
            <YAxis
              width={48}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => formatMoney(value, { compact: true })}
            />
            <ChartTooltip cursor={{ strokeOpacity: 0.3 }} content={<BalanceTooltip />} />
            <Line
              dataKey="closing"
              type="monotone"
              stroke="var(--color-closing)"
              strokeWidth={2}
              dot={points.length <= 24 ? { r: 4, strokeWidth: 2, stroke: "var(--card)" } : false}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
        <table className="sr-only">
          <caption>Month-end balance, {points.length} months</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Closing balance</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.month}>
                <th scope="row">{formatMonth(point.month)}</th>
                <td>{formatMoney(point.closing)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
