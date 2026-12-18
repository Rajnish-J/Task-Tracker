import { dashboardKpis, percent } from "~/lib/tasks/dashboard";
import type { Dashboard } from "~/lib/tasks/types";

const d = { totalProjects: 2, totalTasks: 9, todo: 3, inProgress: 2, review: 1, done: 3, overdue: 1, dueSoon: 2 } as Dashboard;

test("kpis follow the web order and flag overdue", () => {
  const k = dashboardKpis(d);
  expect(k.map((x) => x.value)).toEqual([2, 9, 2, 3, 1, 2]);
  expect(k.find((x) => x.key === "overdue")?.tone).toBe("danger");
});

test("percent guards zero", () => {
  expect(percent(1, 0)).toBe(0);
  expect(percent(1, 3)).toBe(33);
});
