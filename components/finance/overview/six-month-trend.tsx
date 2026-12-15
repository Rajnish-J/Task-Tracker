"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { formatMoney } from "@/lib/finance/money";
import { buildFinanceHref, FINANCE_MONTH_PARAM, formatMonth, monthName, monthYear, type MonthKey } from "@/lib/finance/month";
import type { TrendPoint } from "@/lib/finance/overview";

// The last six months (spec 4 FT-OVER-05): grouped income and spent bars with
// the closing balance as a line. Bars and line share one ₹ axis, so there is
// no second scale. Income is blue and spent is orange, a pair validated for
// colour-blind readers in light and dark; the balance line wears the text ink.
// Clicking a month opens it. A table with the same figures is there for
// screen readers.

const CONFIG = {
  income: { label: "Income", theme: { light: "#2a6fdb", dark: "#5b9cf5" } },
  spent: { label: "Spent", theme: { light: "#c96a12", dark: "#d9791f" } },
  closing: { label: "Balance", color: "var(--foreground)" },
} satisfies ChartConfig;

const tickLabel = (month: MonthKey) => monthName(monthYear(month).month);

function summary(points: readonly TrendPoint[]): string {
  const first = points[0];
  const last = points[points.length - 1];
  return `Income, spending and closing balance for ${formatMonth(first.month)} to ${formatMonth(last.month)}. ${formatMonth(last.month)}: income ${formatMoney(last.income)}, spent ${formatMoney(last.spent)}, balance ${formatMoney(last.closing)}.`;
}

function TrendTooltip({ active, payload }: { active?: boolean; payload?: { payload: TrendPoint }[] }) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  const rows: [string, number][] = [
    ["Carried forward", point.carriedForward],
    ["Income", point.income],
    ["Spent", point.spent],
    ["Closing", point.closing],
  ];
  return (
    <div className="grid min-w-40 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-2 text-xs shadow-xl">
      <p className="font-medium">{formatMonth(point.month)}</p>
      {rows.map(([label, value]) => (
        <p key={label} className="flex justify-between gap-4 tabular-nums">
          <span className="text-muted-foreground">{label}</span>
          <span className="font-medium">{formatMoney(value)}</span>
        </p>
      ))}
      <p className="text-[10px] text-muted-foreground">Click to open this month</p>
    </div>
  );
}

export function SixMonthTrend({ points, selected }: { points: TrendPoint[]; selected: MonthKey }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { today } = useFinanceShell();

  function open(month: MonthKey) {
    router.push(buildFinanceHref(pathname, searchParams, { [FINANCE_MONTH_PARAM]: month }, today), { scroll: false });
  }

  if (points.length === 0) return null;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Last 6 months</CardTitle>
        <CardDescription>Income and spending by month, with the balance each month closed at.</CardDescription>
      </CardHeader>
      <CardContent>
        <ChartContainer config={CONFIG} role="img" aria-label={summary(points)} className="aspect-auto h-56 w-full">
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
              tickFormatter={(value: MonthKey) => tickLabel(value)}
            />
            <YAxis
              width={44}
              tickLine={false}
              axisLine={false}
              tickFormatter={(value: number) => formatMoney(value, { compact: true })}
            />
            <ChartTooltip cursor={{ fillOpacity: 0.08 }} content={<TrendTooltip />} />
            <ChartLegend content={<ChartLegendContent />} />
            <Bar
              dataKey="income"
              fill="var(--color-income)"
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
              isAnimationActive={false}
              cursor="pointer"
            />
            <Bar
              dataKey="spent"
              fill="var(--color-spent)"
              radius={[4, 4, 0, 0]}
              maxBarSize={22}
              isAnimationActive={false}
              cursor="pointer"
            />
            <Line
              dataKey="closing"
              type="monotone"
              stroke="var(--color-closing)"
              strokeWidth={2}
              dot={{ r: 4, strokeWidth: 2, stroke: "var(--card)" }}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ChartContainer>

        <table className="sr-only">
          <caption>Income, spending and balance for the last {points.length} months</caption>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Carried forward</th>
              <th scope="col">Income</th>
              <th scope="col">Spent</th>
              <th scope="col">Closing balance</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.month} aria-current={point.month === selected ? "true" : undefined}>
                <th scope="row">{formatMonth(point.month)}</th>
                <td>{formatMoney(point.carriedForward)}</td>
                <td>{formatMoney(point.income)}</td>
                <td>{formatMoney(point.spent)}</td>
                <td>{formatMoney(point.closing)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
