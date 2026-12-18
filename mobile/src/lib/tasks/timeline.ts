import type { Priority, TimelineProject } from "./types";

export type TimelineItem = {
  id: string; projectId: string; projectName: string; title: string; columnName: string;
  priority: Priority; start: string; due: string | null;
};
export type TimelineWeek = { key: string; label: string; items: TimelineItem[] };

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// Monday of the week containing the date, as YYYY-MM-DD.
export function weekStart(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
}

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

// Every task, grouped by the week it is due (undated ones last), earliest first.
export function timelineWeeks(projects: TimelineProject[]): TimelineWeek[] {
  const groups = new Map<string, TimelineItem[]>();
  for (const p of projects) for (const c of p.columns) for (const t of c.tasks) {
    const item: TimelineItem = {
      id: t.id, projectId: p.id, projectName: p.name, title: t.title, columnName: c.name, priority: t.priority,
      start: t.createdAt.slice(0, 10), due: t.dueDate ? t.dueDate.slice(0, 10) : null,
    };
    const key = item.due ? weekStart(item.due) : "none";
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === "none" ? 1 : b === "none" ? -1 : a.localeCompare(b)))
    .map(([key, items]) => ({
      key,
      label: key === "none" ? "No due date" : `Week of ${shortDate(key)}`,
      items: items.sort((a, b) => (a.due ?? "").localeCompare(b.due ?? "") || a.title.localeCompare(b.title)),
    }));
}
