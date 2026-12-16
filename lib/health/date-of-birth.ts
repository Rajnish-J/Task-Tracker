import { HEALTH_LIMITS } from "@/lib/health/constants";

// Pure helpers for the Day / Month / Year date-of-birth field
// (components/health/date-of-birth-field.tsx, spec 11 HT-FIX-03).

export type DobParts = { day: string; month: string; year: string };

export function splitIsoDate(value: string | undefined | null): DobParts {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? "");
  if (!match) return { day: "", month: "", year: "" };
  return { year: match[1], month: String(Number(match[2])), day: String(Number(match[3])) };
}

// "YYYY-MM-DD", or "" until all three parts are chosen.
export function joinDobParts({ day, month, year }: DobParts): string {
  if (!day || !month || !year) return "";
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

// `month` is 1–12.
export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

// The days a month offers. With no year yet, February has 29: a leap year is
// still possible.
export function dobDayCount(parts: DobParts): number {
  if (!parts.month) return 31;
  return daysInMonth(parts.year ? Number(parts.year) : 2000, Number(parts.month));
}

// The years a valid age (HEALTH_LIMITS.ageYears) allows on `today`, newest first.
export function birthYears(today: string): number[] {
  const year = Number(today.slice(0, 4));
  const newest = year - HEALTH_LIMITS.ageYears.min;
  const oldest = year - HEALTH_LIMITS.ageYears.max;
  return Array.from({ length: newest - oldest + 1 }, (_, index) => newest - index);
}

// Picking a month or year after the day keeps the day inside the month
// (31 → 30, or Feb 29 → Feb 28 in a non-leap year).
export function clampDobParts(parts: DobParts): DobParts {
  if (!parts.day) return parts;
  const max = dobDayCount(parts);
  return Number(parts.day) > max ? { ...parts, day: String(max) } : parts;
}
