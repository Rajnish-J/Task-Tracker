import { HEALTH_PROFILE_DEFAULTS } from "@/lib/health/constants";
import type { ReminderSettings } from "@/lib/preferences";
import { apiGet } from "~/lib/api/client";
import type { ProfileResponse } from "~/lib/health/types";
import { toDateString } from "~/lib/ui/datetime";

import { at, minutesOf, type Reminder } from "./plan";

// Today and two more days, so they keep coming if the app isn't opened.
export const WATER_DAYS = 3;

const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

// Every `everyHours` from start to end. None are left for today once the goal is met.
export function waterReminders({ start, end, everyHours }: ReminderSettings["water"], goalMet: boolean, now: Date): Reminder[] {
  const out: Reminder[] = [];
  for (let day = goalMet ? 1 : 0; day < WATER_DAYS; day += 1) {
    const date = toDateString(new Date(now.getFullYear(), now.getMonth(), now.getDate() + day));
    for (let minute = minutesOf(start); minute <= minutesOf(end); minute += everyHours * 60) {
      out.push({
        id: `water:${date}:${clock(minute)}`,
        kind: "water",
        at: at(date, clock(minute)),
        title: "Time for some water",
        body: "Log it when you've had a glass.",
        data: { url: "/health/add-water" },
      });
    }
  }
  return out;
}

// Nothing before health onboarding.
export async function loadWaterReminders(settings: ReminderSettings["water"], now: Date): Promise<Reminder[]> {
  const { profile, targets } = await apiGet<ProfileResponse>("/health/profile");
  if (!profile) return [];
  const today = toDateString(now);
  const logs = await apiGet<{ amountMl: number }[]>("/health/water", { from: today, to: today });
  const drunk = logs.reduce((sum, log) => sum + log.amountMl, 0);
  return waterReminders(settings, drunk >= (targets?.waterTargetMl ?? HEALTH_PROFILE_DEFAULTS.waterTargetMl), now);
}
