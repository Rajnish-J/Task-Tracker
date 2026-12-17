import { HEALTH_RANGE_LABELS, HEALTH_RANGE_VALUES, type HealthRange } from "@/lib/health/constants";
import { formatIsoDate } from "@/lib/health/dates";
import { shiftHealthDate } from "@/lib/health/range";

export const RANGE_OPTIONS = HEALTH_RANGE_VALUES.map((value) => ({ value, label: HEALTH_RANGE_LABELS[value] }));

// ‹ moves the anchor back by the window, › forward, never past today. A one-day range steps one day.
export const stepAnchor = (anchor: string, today: string, days: number, dir: -1 | 1) => shiftHealthDate(anchor, dir * days, today);

// The query the dashboard sends: today as the anchor is left out, as on the web.
export const dashboardQuery = (range: HealthRange, anchor: string, today: string) => ({ range, date: anchor < today ? anchor : undefined });

export const anchorLabel = (anchor: string, today: string) => (anchor >= today ? "Today" : formatIsoDate(anchor, { withYear: true }));

export const canGoForward = (anchor: string, today: string) => anchor < today;

// Charts take one point per day; the label is the day-of-month so it stays short.
export const dayPoints = <K extends string>(days: ({ date: string } & Partial<Record<K, number>>)[], key: K) =>
  days.map((d) => ({ label: d.date.slice(5), value: Number(d[key] ?? 0) }));
