import type { Priority } from "./types";

export type TaskForm = {
  title: string; shortDescription: string; description: string; notes: string; referenceUrl: string; priority: Priority; dueDate: string; columnId: string; tagId: string; newTag: string;
};

// The create/update body: empty optional fields are left out; a new tag name wins over a chosen tag.
export function toTaskBody(f: TaskForm) {
  return {
    title: f.title.trim(),
    shortDescription: f.shortDescription.trim() || undefined,
    description: f.description.trim() || undefined,
    notes: f.notes.trim() || undefined,
    referenceUrl: f.referenceUrl.trim() || undefined,
    priority: f.priority,
    columnId: f.columnId,
    dueDate: f.dueDate || undefined,
    ...(f.newTag.trim() ? { tagName: f.newTag.trim() } : f.tagId ? { tagId: f.tagId } : {}),
  };
}
