import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { describeActivity, isWorkout } from "@/lib/health/activity";
import { MEAL_TYPE_LABELS, type HealthRange } from "@/lib/health/constants";
import type { HealthRecentActivity as RecentActivityData } from "@/lib/health/data";
import { addDaysIso, formatIsoDate } from "@/lib/health/dates";
import { HEALTH_ACCENT_CLASSES, HEALTH_METRICS, healthMetricHref, type HealthMetricKey } from "@/lib/health/metrics";
import { formatMl } from "@/lib/health/water";
import { cn } from "@/lib/utils";

// The dashboard's "Recent" panel (spec 8 HT-DASH-07): the latest logs of each
// kind, whatever the range, so the dashboard is something to act on as well as
// read. Each row and each "View all" opens the matching page for the current
// range. Times are formatted on the server in the user's health timezone, so
// they show the user's local day and never differ after hydration.

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDaysIso(today, -1)) return "Yesterday";
  return formatIsoDate(date);
}

function timeLabel(iso: string, timeZone: string | null): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...(timeZone ? { timeZone } : {}),
  }).format(new Date(iso));
}

type Row = { id: string; href: string; primary: string; secondary: string; ariaLabel: string };

function RecentList({
  title,
  metric,
  range,
  rows,
  empty,
}: {
  title: string;
  metric: HealthMetricKey;
  range: HealthRange;
  rows: Row[];
  empty: string;
}) {
  const config = HEALTH_METRICS[metric];
  const accent = HEALTH_ACCENT_CLASSES[config.accent];
  const Icon = config.icon;
  return (
    <Card size="sm" className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2 text-sm">
          <span className={cn("flex size-6 items-center justify-center rounded-md", accent.soft)}>
            <Icon className="size-3.5" aria-hidden />
          </span>
          {title}
        </CardTitle>
        <Link
          href={healthMetricHref(metric, range)}
          scroll={false}
          className="flex shrink-0 items-center gap-0.5 rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          View all
          <span className="sr-only"> {config.label.toLowerCase()}</span>
          <ChevronRight className="size-3.5" aria-hidden />
        </Link>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-3 text-sm text-muted-foreground">{empty}</p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {rows.map((row) => (
              <li key={row.id}>
                <Link
                  href={row.href}
                  scroll={false}
                  aria-label={row.ariaLabel}
                  className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5 text-sm outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span className="min-w-0 truncate">{row.primary}</span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{row.secondary}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function HealthRecentActivity({
  recent,
  range,
  today,
  timeZone,
}: {
  recent: RecentActivityData;
  range: HealthRange;
  today: string;
  timeZone: string | null;
}) {
  const { meals, water, activity, latestWeighIn } = recent;
  // Nothing logged at all: the dashboard's empty state covers it.
  if (meals.length === 0 && water.length === 0 && activity.length === 0 && !latestWeighIn) return null;

  const caloriesHref = healthMetricHref("calories", range);
  const mealRows: Row[] = meals.map((meal) => {
    const label = MEAL_TYPE_LABELS[meal.mealType];
    const items = `${meal.items} ${meal.items === 1 ? "item" : "items"}`;
    return {
      id: meal.id,
      href: caloriesHref,
      primary: `${label} · ${items}`,
      secondary: `${timeLabel(meal.loggedAt, timeZone)} · ${whole.format(meal.calories)} kcal`,
      ariaLabel: `${label} at ${timeLabel(meal.loggedAt, timeZone)}: ${items}, ${whole.format(meal.calories)} kcal. Open the calories page.`,
    };
  });

  const waterHref = healthMetricHref("water", range);
  const waterRows: Row[] = water.map((drink) => {
    const when = `${drink.logDate === today ? "" : `${dayLabel(drink.logDate, today)}, `}${timeLabel(drink.loggedAt, timeZone)}`;
    return {
      id: drink.id,
      href: waterHref,
      primary: formatMl(drink.amountMl),
      secondary: when,
      ariaLabel: `${formatMl(drink.amountMl)} of water, ${when}. Open the water page.`,
    };
  });

  const activityRows: Row[] = activity.map((entry) => {
    const metric = isWorkout(entry) ? "activity" : "steps";
    const description = describeActivity(entry);
    const at = entry.loggedAt ? `, ${timeLabel(entry.loggedAt, timeZone)}` : "";
    const when = `${dayLabel(entry.logDate, today)}${at}`;
    return {
      id: entry.id,
      href: healthMetricHref(metric, range),
      primary: description.charAt(0).toUpperCase() + description.slice(1),
      secondary: when,
      ariaLabel: `${description}, ${when}. Open the ${metric === "steps" ? "steps" : "workouts"} page.`,
    };
  });

  const weighedWhen = latestWeighIn
    ? `${dayLabel(latestWeighIn.logDate, today)}${latestWeighIn.loggedAt ? `, ${timeLabel(latestWeighIn.loggedAt.toISOString(), timeZone)}` : ""}`
    : "";
  const weightRows: Row[] = latestWeighIn
    ? [
        {
          id: latestWeighIn.id,
          href: healthMetricHref("weight", range),
          primary: `${latestWeighIn.weightKg.toFixed(1)} kg`,
          secondary: weighedWhen,
          ariaLabel: `Latest weigh-in: ${latestWeighIn.weightKg.toFixed(1)} kg, ${weighedWhen}. Open the weight page.`,
        },
      ]
    : [];

  return (
    <section aria-labelledby="health-recent-title" className="flex flex-col gap-3">
      <h2 id="health-recent-title" className="text-base font-semibold">
        Recent
      </h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <RecentList title="Today's meals" metric="calories" range={range} rows={mealRows} empty="No meals logged today." />
        <RecentList title="Water" metric="water" range={range} rows={waterRows} empty="No water logged yet." />
        <RecentList title="Activity" metric="activity" range={range} rows={activityRows} empty="No activity logged yet." />
        <RecentList title="Weigh-in" metric="weight" range={range} rows={weightRows} empty="No weigh-in yet." />
      </div>
    </section>
  );
}
