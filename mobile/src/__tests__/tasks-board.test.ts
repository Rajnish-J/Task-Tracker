import { applyMove, checklistProgress, dueState, moveBody } from "~/lib/tasks/board";
import type { BoardColumn, BoardTask } from "~/lib/tasks/types";

const task = (id: string, columnId: string, done = 0): BoardTask => ({
  id, title: id, shortDescription: null, description: null, notes: null, referenceUrl: null, priority: "LOW", dueDate: null, position: 0, columnId, tag: null,
  storyTasks: [{ id: "s", title: "s", description: null, referenceUrl: null, priority: "LOW", dueDate: null, isDone: done > 0, position: 0, tag: null }],
});
const cols: BoardColumn[] = [
  { id: "a", name: "To do", color: null, position: 0, tasks: [task("t1", "a"), task("t2", "a")] },
  { id: "b", name: "Done", color: null, position: 1, tasks: [task("t3", "b")] },
];

test("move goes to the end of the target column; same column is a no-op", () => {
  expect(moveBody(cols, cols[0].tasks[0], "b")).toEqual({ toColumnId: "b", toIndex: 1 });
  expect(moveBody(cols, cols[0].tasks[0], "a")).toBeNull();
});

test("applyMove relocates the card", () => {
  const next = applyMove(cols, "t1", "b");
  expect(next[0].tasks.map((t) => t.id)).toEqual(["t2"]);
  expect(next[1].tasks.map((t) => t.id)).toEqual(["t3", "t1"]);
  expect(next[1].tasks[1].columnId).toBe("b");
});

test("checklist progress and due state", () => {
  expect(checklistProgress(task("x", "a", 1))).toEqual({ done: 1, total: 1 });
  const now = new Date(2026, 11, 17);
  expect(dueState(null, now)).toBe("none");
  expect(dueState("2026-12-10T00:00:00", now)).toBe("overdue");
  expect(dueState("2026-12-20T00:00:00", now)).toBe("soon");
  expect(dueState("2027-02-01T00:00:00", now)).toBe("later");
});
