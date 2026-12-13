import { HEALTH_RANGE_VALUES, type HealthRange } from "@/lib/health/constants";
import { addDaysIso, formatIsoDate, rangeBounds } from "@/lib/health/dates";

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
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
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

// The window a range covers, ending on `today` (the user's calendar date from
// getHealthToday, never a UTC instant), plus the window just before it.
export function resolveHealthRange(range: HealthRange, today: string): ResolvedHealthRange {
  const { from, to, days } = rangeBounds(range, today);
  const previousTo = addDaysIso(from, -1);
  const previousFrom = addDaysIso(previousTo, -(days - 1));
  const withYear = from.slice(0, 4) !== to.slice(0, 4);
  return {
    range,
    from,
    to,
    days,
    label: days === 1 ? "Today" : `Last ${days} days`,
    dates:
      days === 1
        ? formatIsoDate(to)
        : `${formatIsoDate(from, { withYear })} – ${formatIsoDate(to, { withYear })}`,
    previous: { from: previousFrom, to: previousTo },
    previousLabel: days === 1 ? "yesterday" : `the previous ${days} days`,
  };
}
