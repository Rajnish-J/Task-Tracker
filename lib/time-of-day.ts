// Pure helpers for the time picker. Values are "HH:mm" on a 24-hour clock; the
// picker shows them on a 12-hour one.

export type DayPeriod = "AM" | "PM";

export type TimeParts = { hour: number; minute: number; period: DayPeriod };

export const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;
export const MINUTES = Array.from({ length: 60 }, (_, minute) => minute);
export const DAY_PERIODS: readonly DayPeriod[] = ["AM", "PM"];

const pad = (value: number) => String(value).padStart(2, "0");

export function parseTime(value: string | null | undefined): TimeParts | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value ?? "");
  if (!match) return null;
  const hour24 = Number(match[1]);
  return { hour: hour24 % 12 || 12, minute: Number(match[2]), period: hour24 < 12 ? "AM" : "PM" };
}

export function toTimeValue({ hour, minute, period }: TimeParts): string {
  return `${pad((hour % 12) + (period === "PM" ? 12 : 0))}:${pad(minute)}`;
}

// "4:35 PM"
export function formatTimeValue(value: string): string {
  const parts = parseTime(value);
  return parts ? `${parts.hour}:${pad(parts.minute)} ${parts.period}` : "";
}

// Whether any time within the choice is at or before `max`. An hour or AM/PM
// stays open while at least one of its minutes is.
export function isChoiceAllowed(parts: TimeParts, column: keyof TimeParts, max?: string): boolean {
  if (!max) return true;
  const earliest: TimeParts = {
    hour: column === "period" ? 12 : parts.hour,
    minute: column === "minute" ? parts.minute : 0,
    period: parts.period,
  };
  return toTimeValue(earliest) <= max;
}

// The chosen parts as a value, pulled back to `max` when they'd pass it (so
// switching the hour never leaves a time in the future selected).
export function clampTime(parts: TimeParts, max?: string): string {
  const value = toTimeValue(parts);
  return max && value > max ? max : value;
}
