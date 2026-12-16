import { HEALTH_RANGE_VALUES, type HealthRange } from "@/lib/health/constants";
import { addDaysIso, formatIsoDate, isIsoDate, rangeBounds } from "@/lib/health/dates";

// URL state for the health date-range filter (`?range=`). The default range is
// left out of URLs so `/health` and `/health?range=1d` don't both exist as
// separate history entries for the same view.

export const DEFAULT_HEALTH_RANGE: HealthRange = "1d";

export function isHealthRange(value: unknown): value is HealthRange {
  return typeof value === "string" && (HEALTH_RANGE_VALUES as readonly string[]).includes(value);
}

// A missing param is valid (it means the default). Anything else that isn't a
// known range — including a repeated `?range=` — falls back to the default and
// is reported invalid so the caller can replace the URL.
export function parseHealthRange(raw: string | string[] | null | undefined): {
  range: HealthRange;
  valid: boolean;
} {
  if (raw === null || raw === undefined) return { range: DEFAULT_HEALTH_RANGE, valid: true };
  if (isHealthRange(raw)) return { range: raw, valid: true };
  return { range: DEFAULT_HEALTH_RANGE, valid: false };
}

// Builds `pathname?query` from the current params plus a patch (null deletes a
// key). Unrelated params such as `?add=` are kept; `range` is dropped when it
// is the default or not a known range.
export function buildHealthHref(
  pathname: string,
  current: { toString(): string } | null | undefined,
  patch: Record<string, string | null> = {},
): string {
  const params = new URLSearchParams(current?.toString() ?? "");
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  const ranges = params.getAll("range");
  if (ranges.length > 0 && (ranges.length > 1 || ranges[0] === DEFAULT_HEALTH_RANGE || !isHealthRange(ranges[0]))) {
    params.delete("range");
  }
  const dates = params.getAll("date");
  if (dates.length > 0 && (dates.length > 1 || !isIsoDate(dates[0]))) params.delete("date");
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}

// ---------------------------------------------------------------------------
// The anchor day (spec 11 HT-FIX-02)
// ---------------------------------------------------------------------------
//
// `?date=YYYY-MM-DD` is the last day every range covers, so `?range=7d&date=X`
// is the 7 days ending on X. Today is the default and stays out of the URL.

// A missing param is valid and means today. Today itself, a future day, a
// malformed or repeated value all fall back to today and are reported invalid
// so the caller can replace the URL.
export function parseHealthDate(
  raw: string | string[] | null | undefined,
  today: string,
): { date: string; valid: boolean } {
  if (raw === null || raw === undefined) return { date: today, valid: true };
  if (typeof raw === "string" && isIsoDate(raw) && raw < today) return { date: raw, valid: true };
  return { date: today, valid: false };
}

// The `date` patch for buildHealthHref: null (drop it) for today.
export function healthDateParam(date: string, today: string): string | null {
  return date >= today ? null : date;
}

// The anchor moved by `days`, never past today.
export function shiftHealthDate(date: string, days: number, today: string): string {
  const next = addDaysIso(date, days);
  return next > today ? today : next;
}

// ---------------------------------------------------------------------------
// Resolved windows (spec 8 HT-DASH-01)
// ---------------------------------------------------------------------------

export type ResolvedHealthRange = {
  range: HealthRange;
  // Inclusive calendar dates; `to` is always today, so a range never reaches
  // into the future.
  from: string;
  to: string;
  days: number;
  // "Today", "Last 3 days", …
  label: string;
  // "Mar 4" or "Mar 1 – Mar 7" (with years when the window crosses one).
  dates: string;
  // The same-length window immediately before `from`, for deltas.
  previous: { from: string; to: string };
  // "yesterday" or "the previous 7 days".
  previousLabel: string;
};

// The window a range covers, ending on `anchor` (default `today`, the user's
// calendar date from getHealthToday, never a UTC instant), plus the window
// just before it.
export function resolveHealthRange(range: HealthRange, today: string, anchor: string = today): ResolvedHealthRange {
  const end = anchor > today ? today : anchor;
  const { from, to, days } = rangeBounds(range, end);
  const previousTo = addDaysIso(from, -1);
  const previousFrom = addDaysIso(previousTo, -(days - 1));
  const withYear = from.slice(0, 4) !== to.slice(0, 4);
  const isToday = end === today;
  return {
    range,
    from,
    to,
    days,
    label: isToday
      ? days === 1
        ? "Today"
        : `Last ${days} days`
      : days === 1
        ? end === addDaysIso(today, -1)
          ? "Yesterday"
          : formatIsoDate(end, { withYear: end.slice(0, 4) !== today.slice(0, 4) })
        : `${days} days to ${formatIsoDate(end, { withYear: end.slice(0, 4) !== today.slice(0, 4) })}`,
    dates:
      days === 1
        ? formatIsoDate(to)
        : `${formatIsoDate(from, { withYear })} – ${formatIsoDate(to, { withYear })}`,
    previous: { from: previousFrom, to: previousTo },
    previousLabel: days === 1 ? (isToday ? "yesterday" : "the day before") : `the previous ${days} days`,
  };
}
