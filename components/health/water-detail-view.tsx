import { NutritionMetricSummary } from "@/components/health/nutrition-metric-summary";
import { NutritionTrendChart } from "@/components/health/nutrition-trend-chart";
import { WaterLogList } from "@/components/health/water-log-list";
import { WaterPresetButtons } from "@/components/health/water-quick-add";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatIsoDate } from "@/lib/health/dates";
import { HEALTH_METRICS } from "@/lib/health/metrics";
import type { DailyTarget } from "@/lib/health/nutrition";
import { formatMl, type WaterSummary } from "@/lib/health/water";
import { cn } from "@/lib/utils";

// Body of /health/water (spec 6 HT-WATER-03): hero against the daily target,
// the presets, daily bars with the target line, the log and the per-day
// history. Everything comes from one WaterSummary, which the dashboard card
// also uses, so the two always show the same totals.

export function WaterDetailView({
  summary,
  target,
  today,
  timeZone,
  rangeLabel,
}: {
  summary: WaterSummary;
  target: DailyTarget;
  today: string;
  timeZone: string | null;
  rangeLabel: string;
}) {
  const config = HEALTH_METRICS.water;
  const metDays = summary.history.filter((row) => row.goalMet).length;

  return (
    <div className="space-y-6">
      <NutritionMetricSummary
        label={config.label}
        unit="ml"
        accent={config.accent}
        total={summary.totalMl}
        days={summary.days}
        rangeLabel={rangeLabel}
        singleDay={summary.days === 1}
        target={target}
        overIsBad={false}
      />

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader>
          <CardTitle className="text-sm">Quick add</CardTitle>
          <CardDescription>One tap logs a drink for today. Coffee and tea count as water.</CardDescription>
        </CardHeader>
        <CardContent>
          <WaterPresetButtons size="large" />
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="bg-card/80 backdrop-blur lg:col-span-3">
          <CardHeader>
            <CardTitle>Daily water</CardTitle>
            <CardDescription>
              Water logged each day against your {target.source === "default" ? "default " : ""}target.
              {summary.days > 1 ? ` Goal met on ${metDays} of ${summary.days} days.` : null}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <NutritionTrendChart
              series={summary.series}
              average={null}
              target={target.value}
              kind="target"
              overIsBad={false}
              unit="ml"
              label={config.label}
              accent={config.accent}
            />
          </CardContent>
        </Card>

        <div className="lg:col-span-2">
          <WaterLogList groups={summary.groups} today={today} timeZone={timeZone} rangeLabel={rangeLabel} />
        </div>
      </div>

      <Card className="bg-card/80 backdrop-blur">
        <CardHeader>
          <CardTitle>History</CardTitle>
          <CardDescription>Every day in this range. Days with no drinks count as 0.</CardDescription>
        </CardHeader>
        <CardContent>
          <ScrollArea viewportClassName="max-h-96">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Of goal</TableHead>
                  <TableHead className="text-right">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {summary.history.map((row) => (
                  <TableRow key={row.date}>
                    <TableCell>{row.date === today ? "Today" : formatIsoDate(row.date, { withYear: true })}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMl(row.totalMl)}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.pct}%</TableCell>
                    <TableCell className="text-right">
                      {row.goalMet ? (
                        <Badge className="bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-400">Goal met</Badge>
                      ) : (
                        <span className={cn("text-xs text-muted-foreground", row.totalMl === 0 && "italic")}>
                          {row.totalMl === 0 ? "Nothing logged" : `${formatMl(target.value - row.totalMl)} short`}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Targets are a general guide, not medical advice. How much you need depends on your body, climate and activity.
      </p>
    </div>
  );
}
