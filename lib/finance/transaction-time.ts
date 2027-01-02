// A transaction's optional time of day. Pure, so it is unit-tested and shared
// by the form and the server.
//
// `occurredAt` holds the user's wall clock written as if it were UTC, the way
// the Excel import stores it: 16:35 on the 10th is 2026-12-10T16:35Z wherever
// the user is. Read it back in UTC; never convert it to a timezone.

import { addDaysIso, isValidTimeZone, timeOfDayIn, todayIso } from "@/lib/health/dates";

export function toOccurredAt(date: string, time: string): Date {
  return new Date(`${date}T${time}Z`);
}

// "HH:mm", or null when the row has no time.
export function occurredTimeOf(occurredAt: Date | null): string | null {
  return occurredAt ? occurredAt.toISOString().slice(11, 16) : null;
}

// What an edit stores. `time` undefined keeps the stored time (a client that
// doesn't know about times must not erase it), "" clears it. The stored time
// follows the row to a new date, and keeps its seconds while the "HH:mm" the
// user sees is unchanged.
export function nextOccurredAt(existing: Date | null, date: string, time: string | undefined): Date | null {
  if (time === "") return null;
  if (time !== undefined && time !== occurredTimeOf(existing)) return toOccurredAt(date, time);
  return existing ? toOccurredAt(date, existing.toISOString().slice(11, 23)) : null;
}

// The latest "HH:mm" allowed on `today`, with a minute of slack for clock skew
// between the browser and the server. Undefined (no check) when the user's
// timezone isn't known.
export function latestTimeToday(today: string, timeZone: string | null, now: Date = new Date()): string | undefined {
  if (!isValidTimeZone(timeZone)) return undefined;
  const soon = new Date(now.getTime() + 60_000);
  return todayIso(timeZone, soon) >= addDaysIso(today, 1) ? "23:59" : timeOfDayIn(soon, timeZone);
}
