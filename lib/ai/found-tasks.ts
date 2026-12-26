// The tasks a search found, read from the action's own result for the cards on
// the web and Android (CHAT-UI-02), never from what the AI wrote about them.
import type { ToolCallView } from "@/lib/ai/chat-types";

export type FoundTask = {
  id: string;
  title: string;
  status: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  dueDate?: string;
  projectId: string;
  project: string;
};

// Cards shown before "Show all".
export const CARDS_SHOWN = 5;

export function foundTasks(call: Pick<ToolCallView, "name" | "state" | "result">) {
  if (call.name !== "find_tasks" || call.state !== "ok" || !call.result) return null;
  try {
    const { total, tasks } = JSON.parse(call.result) as { total: number; tasks: FoundTask[] };
    return Array.isArray(tasks) && tasks.length ? { total, tasks } : null;
  } catch {
    // Cut short, as in chats saved by an older version.
    return null;
  }
}

export const taskPath = (task: FoundTask) => `/projects/${task.projectId}?task=${task.id}`;

// "25 Dec", the same day in every time zone.
export const dueText = (dueDate: string) =>
  new Date(`${dueDate}T00:00:00Z`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
