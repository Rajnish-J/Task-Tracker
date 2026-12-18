import { DEFAULT_REMINDERS, type Preferences, type ReminderSettings } from "@/lib/preferences";
import { apiGet } from "~/lib/api/client";

import { loadPaymentReminders } from "./payments";
import type { QuietHours, Reminder, ReminderKind } from "./plan";
import { loadTaskReminders } from "./tasks";
import { loadWaterReminders } from "./water";

// One kind of reminder: reads what it needs from the API and lists what should
// be scheduled. A switched-off kind returns nothing, which cancels it.
export type Source = { kind: ReminderKind; load: (now: Date) => Promise<Reminder[]> };

export type Plan = { quiet: QuietHours; sources: Source[] };

// Each kind's source, built from the user's settings.
const sourcesFor = ({ tasks, payments, water }: ReminderSettings): Source[] => [
  { kind: "tasks", load: async () => (tasks.enabled ? loadTaskReminders(tasks.time) : []) },
  { kind: "payments", load: async () => (payments.enabled ? loadPaymentReminders(payments.time) : []) },
  { kind: "water", load: async (now) => (water.enabled ? loadWaterReminders(water, now) : []) },
];

export async function loadPlan(): Promise<Plan> {
  // A server from before spec 14 sends no reminder settings.
  const settings = (await apiGet<Preferences>("/preferences")).reminders ?? DEFAULT_REMINDERS;
  return { quiet: settings.quiet, sources: sourcesFor(settings) };
}
