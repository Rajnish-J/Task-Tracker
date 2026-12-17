import type { Priority } from "./types";

export type TaskForm = {
  title: string; description: string; priority: Priority; dueDate: string; columnId: string; tagId: string; newTag: string;
};

// The create/update body: empty optional fields are left out; a new tag name wins over a chosen tag.
export function toTaskBody(f: TaskForm) {
  return {
    title: f.title.trim(),
    description: f.description.trim() || undefined,
    priority: f.priority,
    columnId: f.columnId,
    dueDate: f.dueDate || undefined,
    ...(f.newTag.trim() ? { tagName: f.newTag.trim() } : f.tagId ? { tagId: f.tagId } : {}),
  };
}
