import { isTimeOfDay, zonedInstant } from "@/lib/health/dates";

// When a drink or meal happened (spec 11 HT-FIX-01). The dialogs send the log
// date and an optional "HH:mm" time in the user's timezone.

// A back-dated log with no time is placed at noon, so it sorts sensibly in
// its day without pretending to know the hour.
export const BACKDATED_DEFAULT_TIME = "12:00";

// Clock skew allowed between the browser and the server before a time counts
// as "in the future".
const FUTURE_SLACK_MS = 60_000;

export const FUTURE_TIME_MESSAGE = "That time hasn't happened yet.";

export type ResolvedLoggedAt = { ok: true; loggedAt: Date | null } | { ok: false; message: string };

// `loggedAt: null` means "now": the caller stamps the row with the database
// clock. A time on today, or any time on a past day, becomes that instant.
export function resolveLoggedAt({
  logDate,
  time,
  today,
  timeZone,
  now = new Date(),
}: {
  logDate: string;
  time?: string | null;
  today: string;
  timeZone: string | null;
  now?: Date;
}): ResolvedLoggedAt {
  if (!time) {
    if (logDate >= today) return { ok: true, loggedAt: null };
    return { ok: true, loggedAt: zonedInstant(logDate, BACKDATED_DEFAULT_TIME, timeZone) };
  }
  if (!isTimeOfDay(time)) return { ok: false, message: "Enter a time like 08:30." };
  const loggedAt = zonedInstant(logDate, time, timeZone);
  if (loggedAt.getTime() > now.getTime() + FUTURE_SLACK_MS) return { ok: false, message: FUTURE_TIME_MESSAGE };
  return { ok: true, loggedAt };
}
