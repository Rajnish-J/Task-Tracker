// What to schedule, worked out from plain data: no device or network access here.

export type ReminderKind = "tasks" | "payments" | "water";

export type Reminder = {
  // Starts with its kind, so a sync can replace one kind and leave the others.
  id: string;
  kind: ReminderKind;
  at: Date;
  title: string;
  body: string;
  // Where a tap goes. `teamId` is set (null = personal) when the screen depends on the space.
  data: { url: string; teamId?: string | null };
};

// HH:mm, local. A window whose end is before its start crosses midnight.
export type QuietHours = { enabled: boolean; start: string; end: string };

export const HORIZON_DAYS = 14;
// Android caps the alarms one app may hold; the soonest are the ones that matter.
export const MAX_SCHEDULED = 100;

export const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

// The local time `time` on the YYYY-MM-DD `date`.
export function at(date: string, time: string): Date {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d, Math.floor(minutesOf(time) / 60), minutesOf(time) % 60);
}

export function inQuietHours(when: Date, quiet: QuietHours): boolean {
  if (!quiet.enabled) return false;
  const now = when.getHours() * 60 + when.getMinutes();
  const start = minutesOf(quiet.start);
  const end = minutesOf(quiet.end);
  return start <= end ? now >= start && now < end : now >= start || now < end;
}

// The first moment at or after `when` that is outside the quiet window.
export function afterQuietHours(when: Date, quiet: QuietHours): Date {
  if (!inQuietHours(when, quiet)) return when;
  const end = minutesOf(quiet.end);
  const out = new Date(when.getFullYear(), when.getMonth(), when.getDate(), Math.floor(end / 60), end % 60);
  if (out <= when) out.setDate(out.getDate() + 1);
  return out;
}

// Applies quiet hours (water is dropped, the rest wait until they end), keeps
// what is still to come within the horizon, and caps the count.
export function finalize(candidates: Reminder[], quiet: QuietHours, now: Date): Reminder[] {
  const horizon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + HORIZON_DAYS + 1);
  return candidates
    .flatMap((r) => {
      if (!inQuietHours(r.at, quiet)) return [r];
      return r.kind === "water" ? [] : [{ ...r, at: afterQuietHours(r.at, quiet) }];
    })
    .filter((r) => r.at > now && r.at < horizon)
    .sort((a, b) => a.at.getTime() - b.at.getTime() || a.id.localeCompare(b.id))
    .slice(0, MAX_SCHEDULED);
}
