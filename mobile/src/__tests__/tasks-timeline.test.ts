import { timelineWeeks, weekStart } from "~/lib/tasks/timeline";
import type { TimelineProject } from "~/lib/tasks/types";

const t = (id: string, dueDate: string | null) => ({ id, title: id, dueDate, createdAt: "2026-12-01T00:00:00", priority: "LOW" }) as never;
const projects: TimelineProject[] = [
  { id: "p", name: "P", columns: [{ id: "c", name: "To do", tasks: [t("a", "2026-12-17"), t("b", null), t("c", "2026-12-14"), t("d", "2026-12-30")] }] },
];

test("weeks start on Monday", () => {
  expect(weekStart("2026-12-17")).toBe("2026-12-14");
  expect(weekStart("2026-12-20")).toBe("2026-12-14");
  expect(weekStart("2026-12-21")).toBe("2026-12-21");
});

test("groups by due week, earliest first, undated last", () => {
  const w = timelineWeeks(projects);
  expect(w.map((x) => x.key)).toEqual(["2026-12-14", "2026-12-28", "none"]);
  expect(w[0].items.map((i) => i.id)).toEqual(["c", "a"]);
  expect(w[2].label).toBe("No due date");
});
