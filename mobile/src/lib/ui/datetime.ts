import { FUTURE_TIME_MESSAGE } from "@/lib/health/log-time";

export { FUTURE_TIME_MESSAGE };

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD (never UTC). */
export const toDateString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** Local time as HH:mm. */
export const toTimeString = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** Parses a local YYYY-MM-DD (optionally with an HH:mm) into a Date; null if invalid. */
export function parseLocal(date: string, time = "00:00"): Date | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, mo, da, h, mi] = [+d[1], +d[2], +d[3], +t[1], +t[2]];
  const out = new Date(y, mo - 1, da, h, mi);
  const ok = out.getFullYear() === y && out.getMonth() === mo - 1 && out.getDate() === da && h < 24 && mi < 60;
  return ok ? out : null;
}

/** Clamps a YYYY-MM-DD between optional min and max (lexicographic order matches date order). */
export function clampDate(value: string, min?: string, max?: string) {
  if (min && value < min) return min;
  if (max && value > max) return max;
  return value;
}

/** An error message when date+time is later than now; null when fine. */
export function futureTimeError(date: string, time: string, now = new Date()): string | null {
  const at = parseLocal(date, time);
  return at && at.getTime() > now.getTime() ? FUTURE_TIME_MESSAGE : null;
}

/** Combines a picked date and a picked time into one local Date. */
export function combine(date: Date, time: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), time.getHours(), time.getMinutes());
}
