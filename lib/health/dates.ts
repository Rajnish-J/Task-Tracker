import { HEALTH_RANGE_DAYS, type HealthRange } from "./constants";

// Calendar-day helpers for the health module. Every log date is a
// "YYYY-MM-DD" string in the user's local time (see lib/db/health-schema.ts),
// so these functions do date arithmetic on the string's calendar day in UTC,
// where no daylight-saving shift can move it.
//
// "Today" depends on the user's timezone, which the server doesn't know. The
// health shells write it to the HEALTH_TZ_COOKIE cookie (see
// components/health/health-tz-sync.tsx); lib/health/today.ts reads it.

export const HEALTH_TZ_COOKIE = "health-tz";

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

// Parses a calendar date. Rejects malformed strings and impossible days
// such as 2026-02-30.
export function parseIsoDate(value: string): Date | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    return null;
  }
  return date;
}

export function isIsoDate(value: unknown): value is string {
  return typeof value === "string" && parseIsoDate(value) !== null;
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

// True for an IANA zone name the runtime understands (e.g. "Asia/Kolkata").
export function isValidTimeZone(timeZone: string | null | undefined): timeZone is string {
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

// Today's calendar date in `timeZone` (the runtime's zone when missing or
// invalid).
export function todayIso(timeZone?: string | null, now: Date = new Date()): string {
  const zone = isValidTimeZone(timeZone) ? timeZone : undefined;
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDaysIso(value: string, days: number): string {
  const date = parseIsoDate(value);
  if (!date) throw new RangeError(`Invalid date: ${value}`);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

// The same calendar day `years` years away; Feb 29 lands on Feb 28 in a
// non-leap year.
export function addYearsIso(value: string, years: number): string {
  const date = parseIsoDate(value);
  if (!date) throw new RangeError(`Invalid date: ${value}`);
  const year = date.getUTCFullYear() + years;
  const month = date.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return toIso(new Date(Date.UTC(year, month, Math.min(date.getUTCDate(), lastDay))));
}

// Whole days from `from` to `to` (negative when `to` is earlier).
export function daysBetween(from: string, to: string): number {
  const a = parseIsoDate(from);
  const b = parseIsoDate(to);
  if (!a || !b) throw new RangeError(`Invalid date: ${!a ? from : to}`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

// Inclusive window ending today: "1d" is just today, "7d" is today and the
// six days before it.
export function rangeBounds(range: HealthRange, today: string): { from: string; to: string; days: number } {
  const days = HEALTH_RANGE_DAYS[range];
  return { from: addDaysIso(today, -(days - 1)), to: today, days };
}

// Every date from `from` to `to`, inclusive.
export function eachDayIso(from: string, to: string): string[] {
  const out: string[] = [];
  for (let day = from; day <= to; day = addDaysIso(day, 1)) out.push(day);
  return out;
}

// "Mar 4" (or "Mar 4, 2025" when `withYear`). Formatted in UTC so the
// calendar day never shifts.
export function formatIsoDate(value: string, { withYear = false }: { withYear?: boolean } = {}): string {
  const date = parseIsoDate(value);
  if (!date) return value;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  }).format(date);
}

// ---------------------------------------------------------------------------
// Times of day (spec 11 HT-FIX-01)
// ---------------------------------------------------------------------------

const TIME_OF_DAY = /^([01]\d|2[0-3]):([0-5]\d)$/;

// "HH:mm" on a 24-hour clock, as <input type="time"> sends it.
export function isTimeOfDay(value: unknown): value is string {
  return typeof value === "string" && TIME_OF_DAY.test(value);
}

// The wall-clock offset of `timeZone` from UTC at `instant`, in ms.
function zoneOffsetMs(instant: Date, timeZone: string | undefined): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((part) => part.type === type)?.value);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

// The instant at which the clock in `timeZone` (the runtime's zone when
// missing or invalid) reads `date` `time`. A time skipped by a DST change
// lands just after the gap; a repeated one picks the first.
export function zonedInstant(date: string, time: string, timeZone?: string | null): Date {
  const day = parseIsoDate(date);
  const match = TIME_OF_DAY.exec(time);
  if (!day || !match) throw new RangeError(`Invalid date or time: ${date} ${time}`);
  const zone = isValidTimeZone(timeZone) ? timeZone : undefined;
  const wall = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), Number(match[1]), Number(match[2]));
  const guess = wall - zoneOffsetMs(new Date(wall), zone);
  return new Date(wall - zoneOffsetMs(new Date(guess), zone));
}

// "HH:mm" for `instant` on the clock in `timeZone`.
export function timeOfDayIn(instant: Date, timeZone?: string | null): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: isValidTimeZone(timeZone) ? timeZone : undefined,
    hourCycle: "h23",
    hour: "2-digit",
    minute: "2-digit",
  }).format(instant);
}

// "8:30 AM" for `instant` on the clock in `timeZone`. Pass the zone from the
// server (getHealthTimeZone) so server and browser render the same text.
export function formatTimeOfDay(instant: string | Date, timeZone?: string | null): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    ...(isValidTimeZone(timeZone) ? { timeZone } : {}),
  }).format(typeof instant === "string" ? new Date(instant) : instant);
}
