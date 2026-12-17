"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { format } from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

import { useHealthRangeTransition } from "@/components/health/health-range-transition";
import { useHealthShell } from "@/components/health/health-shell-context";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { PickerSurface } from "@/components/ui/picker-surface";
import { usePickerSheet } from "@/hooks/use-picker-sheet";
import { HEALTH_RANGE_LABELS, HEALTH_RANGE_VALUES, type HealthRange } from "@/lib/health/constants";
import { addDaysIso, parseIsoDate, todayIso } from "@/lib/health/dates";
import {
  buildHealthHref,
  healthDateParam,
  parseHealthDate,
  parseHealthRange,
  shiftHealthDate,
} from "@/lib/health/range";
import { cn } from "@/lib/utils";

// Compact labels so all six segments fit a 360px screen.
const SHORT_LABELS: Record<HealthRange, string> = {
  "1d": "Today",
  "3d": "3D",
  "5d": "5D",
  "7d": "1W",
  "14d": "2W",
  "30d": "1M",
};

// Segmented date-range control. The range lives in `?range=` (each pick pushes
// a history entry, so back/forward restore the previous range) and every other
// param is kept. A plain click navigates inside the shared range transition so
// the page can show its skeleton at once; the segments stay real links, so
// modified clicks (new tab, new window) still work.
export function HealthRangeFilter({ className }: { className?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate } = useHealthRangeTransition();
  const { range: active } = parseHealthRange(searchParams.get("range"));

  return (
    <div
      role="group"
      aria-label="Date range"
      className={cn(
        "no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-full border border-border/70 bg-card/70 p-1 backdrop-blur",
        className,
      )}
    >
      {HEALTH_RANGE_VALUES.map((range) => {
        const selected = range === active;
        const href = buildHealthHref(pathname, searchParams, { range });
        return (
          <Link
            key={range}
            href={href}
            scroll={false}
            onClick={(event) => {
              if (event.defaultPrevented || event.button !== 0) return;
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (!selected) navigate(href);
            }}
            aria-current={selected ? "true" : undefined}
            aria-label={HEALTH_RANGE_LABELS[range]}
            title={HEALTH_RANGE_LABELS[range]}
            className={cn(
              "shrink-0 rounded-full px-3 py-1 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50",
              selected && "bg-emerald-500/15 text-emerald-700 hover:text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300 dark:hover:text-emerald-300",
            )}
          >
            <span className="sm:hidden">{SHORT_LABELS[range]}</span>
            <span className="hidden sm:inline">{HEALTH_RANGE_LABELS[range]}</span>
          </Link>
        );
      })}
    </div>
  );
}

// The user's today: the server's (timezone cookie) when the shell has it,
// else the browser's.
function useHealthToday(): string {
  const { today } = useHealthShell();
  return today ?? todayIso();
}

// A local Date on the same calendar day, so date-fns and the calendar never
// shift it.
function localDate(iso: string): Date {
  const parsed = parseIsoDate(iso) ?? new Date();
  return new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate());
}

function toIso(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  if (date === addDaysIso(today, -1)) return "Yesterday";
  return format(localDate(date), date.slice(0, 4) === today.slice(0, 4) ? "EEE, MMM d" : "MMM d, yyyy");
}

// The day every range ends on (`?date=`, spec 11 HT-FIX-02): step one day
// back or forward, pick any past day, or jump back to today. Each move pushes
// a history entry, so back/forward retrace the steps; other params stay.
export function HealthDayNavigator({ className }: { className?: string }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { navigate } = useHealthRangeTransition();
  const today = useHealthToday();
  const { date: anchor } = parseHealthDate(searchParams.get("date") ?? undefined, today);
  const [open, setOpen] = React.useState(false);
  const asSheet = usePickerSheet();

  const hrefFor = (date: string) => buildHealthHref(pathname, searchParams, { date: healthDateParam(date, today) });
  const go = (date: string) => {
    if (date !== anchor) navigate(hrefFor(date));
  };
  const previous = shiftHealthDate(anchor, -1, today);
  const atToday = anchor >= today;
  const label = dayLabel(anchor, today);

  return (
    <div
      role="group"
      aria-label="Day"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-card/70 p-1 backdrop-blur",
        className,
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="rounded-full"
        onClick={() => go(previous)}
        aria-label={`Previous day, ${dayLabel(previous, today)}`}
        title="Previous day"
      >
        <ChevronLeft />
      </Button>
      <PickerSurface
        open={open}
        onOpenChange={setOpen}
        title="Pick a day"
        trigger={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            className="min-w-24 rounded-full tabular-nums"
            aria-label={`Showing ${label}. Pick a day`}
          />
        }
        triggerContent={
          <>
            <CalendarDays />
            {label}
          </>
        }
      >
        <Calendar
          mode="single"
          selected={localDate(anchor)}
          defaultMonth={localDate(anchor)}
          endMonth={localDate(today)}
          disabled={{ after: localDate(today) }}
          onSelect={(selected) => {
            setOpen(false);
            if (selected) go(toIso(selected));
          }}
          className={cn(asSheet && "mx-auto [--cell-size:--spacing(10)]")}
          autoFocus
        />
      </PickerSurface>
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        className="rounded-full"
        onClick={() => go(shiftHealthDate(anchor, 1, today))}
        disabled={atToday}
        aria-label={atToday ? "Next day (already today)" : `Next day, ${dayLabel(shiftHealthDate(anchor, 1, today), today)}`}
        title="Next day"
      >
        <ChevronRight />
      </Button>
      {atToday ? null : (
        <Button type="button" variant="ghost" size="xs" className="rounded-full" onClick={() => go(today)}>
          Today
        </Button>
      )}
    </div>
  );
}

// Replaces an unknown `?range=` (e.g. `?range=90d`) or a `?date=` that is
// today, in the future or malformed with the canonical URL, so the address bar
// never disagrees with what the page shows. Other params stay.
export function HealthRangeCanonicalizer() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const today = useHealthToday();
  const raw = searchParams.getAll("range");
  const rawDates = searchParams.getAll("date");
  const invalidRange = raw.length > 1 || (raw.length === 1 && !parseHealthRange(raw[0]).valid);
  const invalidDate =
    rawDates.length > 0 && !parseHealthDate(rawDates.length === 1 ? rawDates[0] : rawDates, today).valid;

  React.useEffect(() => {
    if (invalidRange || invalidDate) {
      router.replace(buildHealthHref(pathname, searchParams, invalidDate ? { date: null } : {}), { scroll: false });
    }
  }, [invalidRange, invalidDate, pathname, router, searchParams]);

  return null;
}
