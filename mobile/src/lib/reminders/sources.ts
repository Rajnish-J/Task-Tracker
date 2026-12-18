import type { QuietHours, Reminder, ReminderKind } from "./plan";

// One kind of reminder: reads what it needs from the API and lists what should
// be scheduled. A switched-off kind returns nothing, which cancels it.
export type Source = { kind: ReminderKind; load: (now: Date) => Promise<Reminder[]> };

export type Plan = { quiet: QuietHours; sources: Source[] };

export async function loadPlan(): Promise<Plan> {
  return { quiet: { enabled: false, start: "22:00", end: "07:00" }, sources: [] };
}
