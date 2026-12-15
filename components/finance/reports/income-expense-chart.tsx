"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Bar, CartesianGrid, ComposedChart, Line, ReferenceLine, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/finance/money";
import { formatMonth, type MonthKey } from "@/lib/finance/month";
import { shortMonthLabel, type MonthlyPoint } from "@/lib/finance/reports";
import { cn } from "@/lib/utils";

// Income vs expense (spec 10 FT-REPORT-02): grouped bars per month with the
// net as a line. Same blue/orange pair as the Overview trend (validated for
// colour-blind readers in light and dark); the net line wears the text ink.
// Gap months are zero bars, so no month disappears from the axis. Clicking a
// month opens it. A table with the same figures is there for screen readers.

const CONFIG = {
  income: { label: "Income", theme: { light: "#2a6fdb", dark: "#5b9cf5" } },
  spent: { label: "Spent", theme: { light: "#c96a12", dark: "#d9791f" } },
  net: { label: "Net", color: "var(--foreground)" },
} satisfies ChartConfig;

function percent(rate: number | null): string {
  return rate === null ? "–" : `${Math.round(rate * 100)}%`;
}

function summary(points: readonly MonthlyPoint[]): string {
  const income = points.reduce((sum, p) => sum + p.income, 0);
  const spent = points.reduce((sum, p) => sum + p.spent, 0);
  return `Income and spending for ${formatMonth(points[0].month)} to ${formatMonth(points[points.length - 1].month)}. In total, income ${formatMoney(income)}, spent ${formatMoney(spent)}, net ${formatMoney(income - spent, { sign: true })}.`;
}

function ChartTip({ active, payload }: { active?: boolean; payload?: { payload: MonthlyPoint }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const rows: [string, string, boolean?][] = [
    ["Income", formatMoney(point.income)],
    ["Spent", formatMoney(point.spent)],
    ["Net", formatMoney(point.net, { sign: true }), point.net < 0],
    ["Savings rate", percent(point.savingsRate), point.savingsRate !== null && point.savingsRate < 0],
    [point.isInProgress ? "Balance so far" : "Carried forward", formatMoney(point.closing), point.closing < 0],
  ];
  return (
    <div className="grid min-w-44 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <p className="font-medium">{formatMonth(point.month)}</p>
      {rows.map(([label, value, negative]) => (
        <p key={label} className="flex justify-between gap-4 tabular-nums">
          <span className="text-muted-foreground">{label}</span>
          <span className={cn("font-medium", negative && "text-destructive")}>{value}</span>
        </p>
      ))}
      <p className="text-[10px] text-muted-foreground">Click to open this month</p>
    </div>
  );
}

export function IncomeExpenseChart({ points, account }: { points: MonthlyPoint[]; account: string | null }) {
  const router = useRouter();
  if (points.length === 0) return null;

  function open(month: MonthKey) {
    router.push(`/finance/months/${month}${account ? `?account=${encodeURIComponent(account)}` : ""}`);
  }

  const hasDeficit = points.some((p) => p.net < 0);

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Income vs expense</CardTitle>
        <CardDescription>
          What came in and what went out each month, with the net as a line
          {hasDeficit ? "; months below the zero line spent more than they earned" : ""}.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={CONFIG} role="img" aria-label={summary(points)} className="aspect-auto h-64 w-full">
          <ComposedChart
            data={points}
            margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            onClick={(state) => {
              const month = state?.activeLabel as MonthKey | undefined;
              if (month) open(month);
            }}
          >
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
            {hasDeficit ? <ReferenceLine y={0} stroke="var(--muted-foreground)" strokeOpacity={0.6} /> : null}
            <ChartTooltip cursor={{ fillOpacity: 0.08 }} content={<ChartTip />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar dataKey="income" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} cursor="pointer" />
            <Bar dataKey="spent" fill="var(--color-spent)" radius={[4, 4, 0, 0]} maxBarSize={20} isAnimationActive={false} cursor="pointer" />
            <Line
              dataKey="net"
              type="monotone"
              stroke="var(--color-net)"
              strokeWidth={2}
              strokeDasharray="5 3"
              dot={{ r: 3, strokeWidth: 2, stroke: "var(--card)" }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>

        <table className="sr-only">
          <caption>Income, spending, net and savings rate by month</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Income</th>
              <th scope="col">Spent</th>
              <th scope="col">Net</th>
              <th scope="col">Savings rate</th>
              <th scope="col">Carried forward</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.month}>
                <th scope="row">{formatMonth(point.month)}</th>
                <td>{formatMoney(point.income)}</td>
                <td>{formatMoney(point.spent)}</td>
                <td>{formatMoney(point.net, { sign: true })}</td>
                <td>{percent(point.savingsRate)}</td>
                <td>{formatMoney(point.closing)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
