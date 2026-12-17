import { z } from "zod";

import { COLUMN_COLOR_OPTIONS } from "@/lib/constants";
import { PRIORITY_VALUES } from "@/lib/preferences";
import { isSafeHttpUrl } from "@/lib/utils";

// Pure task input schemas: no database or next/* imports, so the Android app
// can import them. lib/db/mutations.ts re-exports them for existing callers.

// Tag fields shared by every create/edit input. Callers provide either a chosen
// `tagId` or a new `tagName` (+ optional `tagColor`); both are optional.
export const tagFields = {
  tagId: z.string().optional(),
  tagName: z.string().trim().max(40).optional(),
  tagColor: z.string().optional(),
};

// A reference link (docs, video, etc.) on a task or story task. Only http(s)
// is accepted — the value is later rendered as a real <a href>, so anything
// else (javascript:, data:, ...) is a stored-XSS risk in a shared workspace.
export const referenceUrlField = z
  .string()
  .trim()
  .max(2048)
  .optional()
  .refine((value) => !value || isSafeHttpUrl(value), {
    message: "Reference link must be a valid http:// or https:// URL",
  });

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  sectionId: z.string().optional(),
  dueDate: z.string().optional(),
  ...tagFields,
});

export const updateProjectSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  sectionId: z.string().optional(),
  dueDate: z.string().optional(),
  ...tagFields,
});

export const createColumnSchema = z.object({
  projectId: z.string().min(1),
  name: z.string().trim().min(2).max(40),
  color: z.enum(COLUMN_COLOR_OPTIONS).optional(),
});

export const updateColumnSchema = z.object({
  projectId: z.string().min(1),
  columnId: z.string().min(1),
  name: z.string().trim().min(2).max(40),
  color: z.enum(COLUMN_COLOR_OPTIONS),
});

export const createTaskSchema = z.object({
  projectId: z.string().min(1),
  columnId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  shortDescription: z.string().trim().max(160).optional(),
  description: z.string().trim().max(600).optional(),
  notes: z.string().trim().max(1200).optional(),
  referenceUrl: referenceUrlField,
  priority: z.enum(PRIORITY_VALUES),
  dueDate: z.string().optional(),
  ...tagFields,
});

export const updateTaskSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  shortDescription: z.string().trim().max(160).optional(),
  description: z.string().trim().max(600).optional(),
  notes: z.string().trim().max(1200).optional(),
  referenceUrl: referenceUrlField,
  priority: z.enum(PRIORITY_VALUES),
  columnId: z.string().min(1),
  dueDate: z.string().optional(),
  ...tagFields,
});

export const moveTaskSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  toColumnId: z.string().min(1),
  toIndex: z.number().int().min(0),
});

export const reorderProjectsSchema = z.object({
  orderedIds: z.array(z.string().min(1)).min(1),
});

export const createSectionSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  parentId: z.string().optional(),
  ...tagFields,
});

export const updateSectionSchema = z.object({
  sectionId: z.string().min(1),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(240).optional(),
  parentId: z.string().optional(),
  ...tagFields,
});

export const createStoryTaskSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(600).optional(),
  referenceUrl: referenceUrlField,
  priority: z.enum(PRIORITY_VALUES),
  dueDate: z.string().optional(),
  ...tagFields,
});

export const updateStoryTaskSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  storyTaskId: z.string().min(1),
  title: z.string().trim().min(2).max(120),
  description: z.string().trim().max(600).optional(),
  referenceUrl: referenceUrlField,
  priority: z.enum(PRIORITY_VALUES),
  dueDate: z.string().optional(),
  ...tagFields,
});

export const updateStoryTasksBatchSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  items: z.array(updateStoryTaskSchema.omit({ projectId: true, taskId: true })).min(1),
});

export const toggleStoryTaskSchema = z.object({
  projectId: z.string().min(1),
  taskId: z.string().min(1),
  storyTaskId: z.string().min(1),
  isDone: z.boolean(),
});
