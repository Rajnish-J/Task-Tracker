import { cookies } from "next/headers";

import { addDaysIso, HEALTH_TZ_COOKIE, isValidTimeZone, todayIso } from "@/lib/health/dates";

// The user's "today" for server components and actions. Reads the timezone
// the health shell stored in a cookie; before that cookie exists (the very
// first request) it falls back to the server's zone.
export async function getHealthTimeZone(): Promise<string | null> {
  const store = await cookies();
  const value = store.get(HEALTH_TZ_COOKIE)?.value;
  const decoded = value ? decodeURIComponent(value) : null;
  return isValidTimeZone(decoded) ? decoded : null;
}

export async function getHealthToday(): Promise<string> {
  return todayIso(await getHealthTimeZone());
}

// The latest log date a write may use. Without a known timezone, allow one day
// past UTC's today so users ahead of UTC can still log their own "today".
export async function getLatestAllowedLogDate(): Promise<string> {
  const timeZone = await getHealthTimeZone();
  return timeZone ? todayIso(timeZone) : addDaysIso(todayIso("UTC"), 1);
}
