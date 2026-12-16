import Link from "next/link";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Minus } from "lucide-react";

import type { HealthRange } from "@/lib/health/constants";
import type { DashboardCardKey, DashboardCardModel, DashboardTone } from "@/lib/health/dashboard-cards";
import { HEALTH_ACCENT_CLASSES, HEALTH_METRICS, healthMetricHref } from "@/lib/health/metrics";
import { cn } from "@/lib/utils";

// The dashboard's KPI cards (spec 8 HT-DASH-03). Each card body is one link
// (one tab stop) to the metric's page for the same range; everything inside it
// is plain text, never a nested control. A card can carry a quick action (the
// water presets, "+ steps", …) as a sibling of the link, its own tab stop.

const TONE_BAR: Record<Exclude<DashboardTone, "neutral">, string> = {
  good: "bg-emerald-500 dark:bg-emerald-400",
  warn: "bg-amber-500 dark:bg-amber-400",
  bad: "bg-rose-500 dark:bg-rose-400",
};

const TONE_TEXT: Record<Exclude<DashboardTone, "neutral">, string> = {
  good: "text-emerald-700 dark:text-emerald-400",
  warn: "text-amber-700 dark:text-amber-400",
  bad: "text-rose-700 dark:text-rose-400",
};

const DELTA_ICON = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus } as const;

export function HealthKpiCard({
  card,
  range,
  date,
  action,
}: {
  card: DashboardCardModel;
  range: HealthRange;
  // `?date=` of the dashboard, carried to the metric page.
  date?: string | null;
  action?: React.ReactNode;
}) {
  const metric = HEALTH_METRICS[card.key];
  const accent = HEALTH_ACCENT_CLASSES[metric.accent];
  const Icon = metric.icon;
  const DeltaIcon = card.delta ? DELTA_ICON[card.delta.direction] : null;


  return (
    <div
      className={cn(
        "relative min-w-0 rounded-xl border bg-card/80 text-card-foreground shadow-xs backdrop-blur transition-colors",
        accent.border,
      )}
    >
      <Link
        href={healthMetricHref(card.key, range, date)}
        scroll={false}
        aria-label={card.ariaLabel}
        className={cn(
          "group flex h-full flex-col gap-2 rounded-xl p-4 outline-none transition-colors hover:bg-muted/30 focus-visible:ring-3 focus-visible:ring-ring/50",
          action && "pr-14",
        )}
      >
        <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", accent.soft)}>
            <Icon className="size-4" aria-hidden />
          </span>
          {metric.label}
        </span>

        <span className="flex flex-wrap items-baseline gap-x-1.5">
          <span className={cn("text-2xl font-semibold tracking-tight tabular-nums", card.tone !== "neutral" && TONE_TEXT[card.tone])}>
            {card.value}
          </span>
          <span className="text-sm text-muted-foreground">{card.unit}</span>
          <span className="text-xs text-muted-foreground">· {card.caption}</span>
        </span>

        {card.progress ? (
          <span className="flex items-center gap-2" title={card.progress.label}>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
              <span
                className={cn("block h-full rounded-full", card.tone === "neutral" ? accent.solid : TONE_BAR[card.tone])}
                style={{ width: `${Math.min(100, Math.max(0, card.progress.ratio * 100))}%` }}
              />
            </span>
            <span className="w-10 shrink-0 text-right text-xs font-medium tabular-nums">{card.progress.pct}%</span>
          </span>
        ) : null}

        <span className="truncate text-xs text-muted-foreground tabular-nums">{card.detail}</span>
        {card.extra ? <span className="truncate text-xs text-muted-foreground tabular-nums">{card.extra}</span> : null}

        <span className="mt-auto flex items-center justify-between gap-2 pt-1 text-xs">
          {card.delta && DeltaIcon ? (
            <span className="flex min-w-0 items-center gap-1 text-muted-foreground tabular-nums">
              <DeltaIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{card.delta.text}</span>
            </span>
          ) : (
            <span />
          )}
          <span className="flex shrink-0 items-center gap-0.5 font-medium text-muted-foreground transition-colors group-hover:text-foreground">
            View details
            <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden />
          </span>
        </span>
      </Link>
      {action ? <div className="absolute top-3 right-3">{action}</div> : null}
    </div>
  );
}

export function HealthDashboardCards({
  cards,
  range,
  date,
  actions = {},
}: {
  cards: readonly DashboardCardModel[];
  range: HealthRange;
  date?: string | null;
  actions?: Partial<Record<DashboardCardKey, React.ReactNode>>;
}) {
  return (
    <section aria-label="Metric summaries" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((card) => (
        <HealthKpiCard key={card.key} card={card} range={range} date={date} action={actions[card.key]} />
      ))}
    </section>
  );
}
