import type { BoardColumn, BoardTask, Priority } from "./types";

export const PRIORITY_LABEL: Record<Priority, string> = { LOW: "Low", MEDIUM: "Medium", HIGH: "High", URGENT: "Urgent" };
export const PRIORITIES: Priority[] = ["LOW", "MEDIUM", "HIGH", "URGENT"];

// Moving to another column drops the card at the end; the same column is a no-op.
export function moveBody(columns: BoardColumn[], task: BoardTask, toColumnId: string) {
  const to = columns.find((c) => c.id === toColumnId);
  if (!to || to.id === task.columnId) return null;
  return { toColumnId, toIndex: to.tasks.length };
}

// The board after a move, used to show it before the server answers.
export function applyMove(columns: BoardColumn[], taskId: string, toColumnId: string): BoardColumn[] {
  const task = columns.flatMap((c) => c.tasks).find((t) => t.id === taskId);
  if (!task) return columns;
  return columns.map((c) => {
    const rest = c.tasks.filter((t) => t.id !== taskId);
    return c.id === toColumnId ? { ...c, tasks: [...rest, { ...task, columnId: toColumnId }] } : { ...c, tasks: rest };
  });
}

export const checklistProgress = (t: BoardTask) => ({ done: t.storyTasks.filter((s) => s.isDone).length, total: t.storyTasks.length });

// Due dates arrive as ISO strings; overdue means before today (local).
export function dueState(dueDate: string | null, now = new Date()): "none" | "overdue" | "soon" | "later" {
  if (!dueDate) return "none";
  const due = new Date(dueDate);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (due < today) return "overdue";
  return due.getTime() - today.getTime() <= 7 * 86_400_000 ? "soon" : "later";
}
