import type { Dashboard } from "./types";

export type Kpi = { key: string; label: string; value: number; tone?: "danger" };

// The headline counts, in the order the web dashboard shows them.
export function dashboardKpis(d: Dashboard): Kpi[] {
  return [
    { key: "projects", label: "Projects", value: d.totalProjects },
    { key: "tasks", label: "Tasks", value: d.totalTasks },
    { key: "inProgress", label: "In progress", value: d.inProgress },
    { key: "done", label: "Done", value: d.done },
    { key: "overdue", label: "Overdue", value: d.overdue, tone: "danger" },
    { key: "dueSoon", label: "Due in 7 days", value: d.dueSoon },
  ];
}

export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
