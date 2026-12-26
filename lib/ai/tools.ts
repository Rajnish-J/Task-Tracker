import type { JSONSchema7 } from "@ai-sdk/provider";
import { openTaskTree } from "@/lib/security/task-tree";
import { asc } from "drizzle-orm";
import { z } from "zod";

import { COLUMN_ACCENT_META, COLUMN_COLOR_OPTIONS } from "@/lib/constants";
import { db } from "@/lib/db";
import {
  createColumnCore,
  createProjectCore,
  createSectionCore,
  createStoryTaskCore,
  createStoryTasksCore,
  createTaskCore,
  deleteColumnCore,
  deleteProjectCore,
  deleteSectionCore,
  deleteStoryTaskCore,
  deleteTaskCore,
  moveTaskCore,
  MutationError,
  parseOptionalDate,
  personalSpace,
  toggleStoryTaskCore,
  updateColumnCore,
  updateProjectCore,
  updateSectionCore,
  updateStoryTaskCore,
  updateTaskCore,
} from "@/lib/db/mutations";
import { PRIORITY_VALUES } from "@/lib/db/schema";
import { statusKeyFromColumnName } from "@/lib/task-status";

// ---------------------------------------------------------------------------
// Chat assistant tools. Definitions are plain Anthropic tool schemas with
// prescriptive when-to-call descriptions; execution funnels into the shared
// mutation core (lib/db/mutations.ts) so the assistant hits exactly the same
// validation, ownership checks and position bookkeeping as the app's own UI.
// ---------------------------------------------------------------------------

// Friendly color names the model can use for columns, mapped to the Tailwind
// accent classes the app stores.
const COLOR_LABELS = COLUMN_COLOR_OPTIONS.map(
  (value) => COLUMN_ACCENT_META[value]?.label ?? value,
);
const COLOR_CLASS_BY_LABEL = new Map(
  COLUMN_COLOR_OPTIONS.map((value) => [COLUMN_ACCENT_META[value]?.label ?? value, value]),
);

const str = { type: "string" as const };
const text = (description: string) => ({ type: "string" as const, description });
const date = text("YYYY-MM-DD");
const priority = { type: "string" as const, enum: [...PRIORITY_VALUES] };

// Removing a value is its own, named request. Models send null for fields they
// are not changing, so null must never erase anything.
const clearList = (fields: string[]) => ({
  type: "array" as const,
  items: { type: "string" as const, enum: fields },
  description: "Only fields the user asked to remove",
});

// Ceiling for one checklist call — keeps a runaway paste bounded.
const MAX_BULK_STORY_TASKS = 25;

// Plain JSON Schema tool definitions. lib/ai/tool-set.ts adapts these into the
// AI SDK ToolSet. Every character here is sent with every message, so they are
// kept short (under 1,800 tokens together; a test holds them to it).
export type ChatToolDef = {
  name: string;
  description: string;
  input_schema: JSONSchema7;
};

const tool = (
  name: string,
  description: string,
  properties: Record<string, JSONSchema7> = {},
  required: string[] = [],
): ChatToolDef => ({
  name,
  description,
  input_schema: {
    type: "object",
    properties,
    ...(required.length ? { required } : {}),
    additionalProperties: false,
  },
});

const items = (properties: Record<string, JSONSchema7>, required: string): JSONSchema7 => ({
  type: "array",
  items: { type: "object", properties, required: [required], additionalProperties: false },
});

const itemFields = {
  title: str,
  description: str,
  referenceUrl: str,
  priority,
  dueDate: date,
};

const onTask = { projectId: str, taskId: str };

export const CHAT_TOOLS: ChatToolDef[] = [
  tool("list_workspace", "All sections, projects and columns with ids."),
  tool(
    "find_tasks",
    "Search all boards: what is due or overdue, or a task by name. If a name matches several tasks, ask which.",
    {
      text: text("Words in the title"),
      dueFrom: date,
      dueTo: date,
      overdue: { type: "boolean" },
      status: text("Column name"),
      priority,
      projectId: str,
    },
  ),
  tool("get_project_board", "A project's columns and tasks.", { projectId: str }, ["projectId"]),
  tool("get_task", "A task in full, with checklist item ids.", onTask, ["projectId", "taskId"]),
  tool("save_section", "Create a section (folder of projects), or update one given sectionId.", {
    sectionId: str,
    name: str,
    description: str,
    parentSectionId: str,
    clear: clearList(["description", "parentSectionId"]),
  }),
  tool("delete_section", "Delete a section. Its projects are kept.", { sectionId: str }, ["sectionId"]),
  tool("save_project", "Create a project (board), or update one given projectId.", {
    projectId: str,
    name: str,
    description: str,
    sectionId: str,
    clear: clearList(["description", "sectionId"]),
  }),
  tool("delete_project", "Delete a project and everything on it.", { projectId: str }, ["projectId"]),
  tool(
    "save_column",
    "Add a status column, or rename or recolor one given columnId.",
    { projectId: str, columnId: str, name: str, color: { type: "string", enum: COLOR_LABELS } },
    ["projectId"],
  ),
  tool(
    "delete_column",
    "Delete a column; its tasks move to another.",
    { projectId: str, columnId: str },
    ["projectId", "columnId"],
  ),
  tool(
    "save_task",
    "Create a task (needs columnId and title; default column To Do), or update one given taskId. A new columnId changes its status.",
    {
      ...onTask,
      columnId: str,
      position: { type: "integer", description: "0 is the top" },
      title: str,
      shortDescription: text("One line"),
      description: str,
      notes: str,
      referenceUrl: str,
      priority,
      dueDate: date,
      clear: clearList(["shortDescription", "description", "notes", "referenceUrl", "dueDate"]),
    },
    ["projectId"],
  ),
  tool("delete_task", "Delete a task.", onTask, ["projectId", "taskId"]),
  tool(
    "add_checklist_items",
    "Add up to 25 checklist items to a task, all in one call, in order.",
    { ...onTask, items: items(itemFields, "title") },
    ["projectId", "taskId", "items"],
  ),
  tool(
    "update_checklist_items",
    "Edit checklist items or mark them done. A task with all done moves to Done.",
    {
      ...onTask,
      items: items(
        {
          itemId: str,
          isDone: { type: "boolean" },
          ...itemFields,
          clear: clearList(["description", "referenceUrl", "dueDate"]),
        },
        "itemId",
      ),
    },
    ["projectId", "taskId", "items"],
  ),
  tool(
    "delete_checklist_item",
    "Delete a checklist item.",
    { ...onTask, itemId: str },
    ["projectId", "taskId", "itemId"],
  ),
];

export type ToolResult = { content: string; isError?: boolean };

const ok = (payload: unknown): ToolResult => ({ content: JSON.stringify(payload) });
const fail = (message: string): ToolResult => ({ content: message, isError: true });

const toDateString = (value: Date | null) =>
  value ? value.toISOString().slice(0, 10) : undefined;

// Loose schema for read-merge tools: string | null | undefined.
const optText = z.string().nullish();

// The value an update keeps for each field: nothing if it is listed in `clear`,
// else the new one, else (missing or null) what is stored.
function merger(input: Record<string, unknown>) {
  const clear = new Set(z.array(z.string()).nullish().parse(input.clear) ?? []);
  return (field: string, current: string | null | undefined) =>
    clear.has(field) ? undefined : (optText.parse(input[field]) ?? current ?? undefined);
}

function colorClassFromLabel(label?: string) {
  if (!label) return undefined;
  return COLOR_CLASS_BY_LABEL.get(label) ?? undefined;
}

// A task's title and lane, to say what was done to it. Empty when it is not in
// the project; the change itself checks who owns the project.
async function taskAbout(projectId: string, taskId: string, space: ReturnType<typeof personalSpace>) {
  const task = await db.query.tasks.findFirst({
    where: (tasks, { eq, and }) => and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)),
    columns: { id: true, title: true, titleEnc: true },
    with: { column: { columns: { name: true } } },
  });
  if (!task) return {};
  await openTaskTree(task, space);
  return { title: task.title, status: task.column?.name };
}

const MAX_FOUND = 50;
// Leaves room under the cap on a tool result, so the list is never cut mid-row.
const MAX_FOUND_CHARS = 5_500;

// Titles are encrypted, so the database narrows by date, priority and project,
// and the words are matched after decrypting.
async function findTasks(uid: string, input: Record<string, unknown>, today: string) {
  const projectId = optText.parse(input.projectId);
  const priority = optText.parse(input.priority);
  const status = optText.parse(input.status)?.trim().toLowerCase();
  const words = optText.parse(input.text)?.toLowerCase().split(/\s+/).filter(Boolean) ?? [];
  const overdue = z.boolean().nullish().parse(input.overdue) ?? false;
  const from = parseOptionalDate(optText.parse(input.dueFrom) ?? undefined);
  const to = parseOptionalDate(optText.parse(input.dueTo) ?? undefined);
  const before = overdue ? parseOptionalDate(today) : null;

  const rows = await db.query.projects.findMany({
    where: (projects, { eq, and }) =>
      and(
        eq(projects.userId, uid),
        projectId ? eq(projects.id, projectId) : undefined,
      ),
    columns: { id: true, name: true },
    with: {
      columns: {
        columns: { id: true, name: true },
        with: {
          tasks: {
            where: (tasks, { eq, and, gte, lte, lt }) =>
              and(
                priority ? eq(tasks.priority, priority as never) : undefined,
                from ? gte(tasks.dueDate, from) : undefined,
                to ? lte(tasks.dueDate, to) : undefined,
                before ? lt(tasks.dueDate, before) : undefined,
              ),
            columns: { id: true, title: true, titleEnc: true, priority: true, dueDate: true },
          },
        },
      },
    },
  });
  await openTaskTree(rows, personalSpace(uid));

  const found = rows
    .flatMap((project) =>
      project.columns
        .filter((column) => !status || column.name.toLowerCase() === status)
        // A task in the Done lane is not overdue.
        .filter((column) => !overdue || statusKeyFromColumnName(column.name) !== "done")
        .flatMap((column) =>
          column.tasks.map((task) => ({
            id: task.id,
            title: task.title,
            status: column.name,
            priority: task.priority,
            dueDate: toDateString(task.dueDate),
            projectId: project.id,
            project: project.name,
            columnId: column.id,
          })),
        ),
    )
    .filter((task) => words.every((word) => task.title.toLowerCase().includes(word)))
    .sort((a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"));

  const shown = found.slice(0, MAX_FOUND);
  while (JSON.stringify(shown).length > MAX_FOUND_CHARS) shown.pop();
  return { total: found.length, tasks: shown };
}

// One change or read on behalf of `uid`. All ownership re-asserts happen in the
// mutation core using the session uid — a wrong or foreign id from the model
// surfaces as an is_error result, never as another user's data.
async function runOperation(
  name: string,
  rawInput: unknown,
  uid: string,
  today: string,
): Promise<ToolResult> {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  // The chat assistant operates on the user's personal space only — team
  // boards are not exposed to it (an explicit non-goal for now).
  const space = personalSpace(uid);
  try {
    switch (name) {
      case "list_sections": {
        const rows = await db.query.sections.findMany({
          where: (sections, { eq }) => eq(sections.userId, uid),
          orderBy: (sections) => [asc(sections.position), asc(sections.name)],
          columns: { id: true, name: true, parentId: true, description: true },
        });
        return ok({ sections: rows });
      }
      case "list_projects": {
        const rows = await db.query.projects.findMany({
          where: (projects, { eq }) => eq(projects.userId, uid),
          orderBy: (projects) => [asc(projects.position), asc(projects.name)],
          columns: { id: true, name: true, sectionId: true, description: true },
          with: {
            columns: {
              orderBy: (columns) => [asc(columns.position)],
              columns: { id: true, name: true, position: true },
            },
          },
        });
        return ok({ projects: rows });
      }
      case "find_tasks":
        return ok(await findTasks(uid, input, today));
      case "get_project_board": {
        const projectId = z.string().min(1).parse(input.projectId);
        const project = await db.query.projects.findFirst({
          where: (projects, { eq, and }) =>
            and(eq(projects.id, projectId), eq(projects.userId, uid)),
          columns: { id: true, name: true, description: true },
          with: {
            columns: {
              orderBy: (columns) => [asc(columns.position)],
              columns: { id: true, name: true, position: true },
              with: {
                tasks: {
                  orderBy: (tasks) => [asc(tasks.position)],
                  columns: {
                    id: true,
                    title: true,
                    titleEnc: true,
                    shortDescription: true,
                    priority: true,
                    dueDate: true,
                    position: true,
                  },
                  with: { storyTasks: { columns: { isDone: true } } },
                },
              },
            },
          },
        });
        if (!project) return fail(`Project ${projectId} not found`);
        await openTaskTree(project, space);
        return ok({
          id: project.id,
          name: project.name,
          description: project.description,
          columns: project.columns.map((column) => ({
            id: column.id,
            name: column.name,
            position: column.position,
            tasks: column.tasks.map((task) => ({
              id: task.id,
              title: task.title,
              shortDescription: task.shortDescription ?? undefined,
              priority: task.priority,
              dueDate: toDateString(task.dueDate),
              position: task.position,
              checklist: {
                done: task.storyTasks.filter((item) => item.isDone).length,
                total: task.storyTasks.length,
              },
            })),
          })),
        });
      }
      case "get_task": {
        const projectId = z.string().min(1).parse(input.projectId);
        const taskId = z.string().min(1).parse(input.taskId);
        const owned = await db.query.projects.findFirst({
          where: (projects, { eq, and }) =>
            and(eq(projects.id, projectId), eq(projects.userId, uid)),
          columns: { id: true },
        });
        if (!owned) return fail(`Project ${projectId} not found`);
        const task = await db.query.tasks.findFirst({
          where: (tasks, { eq, and }) =>
            and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)),
          with: {
            column: { columns: { id: true, name: true } },
            storyTasks: {
              orderBy: (storyTasks) => [asc(storyTasks.position)],
              columns: {
                id: true,
                title: true,
                titleEnc: true,
                description: true,
                priority: true,
                dueDate: true,
                isDone: true,
              },
            },
          },
        });
        if (!task) return fail(`Task ${taskId} not found in project ${projectId}`);
        await openTaskTree(task, space);
        return ok({
          id: task.id,
          title: task.title,
          shortDescription: task.shortDescription ?? undefined,
          description: task.description ?? undefined,
          notes: task.notes ?? undefined,
          priority: task.priority,
          dueDate: toDateString(task.dueDate),
          column: task.column,
          checklist: task.storyTasks.map((item) => ({
            id: item.id,
            title: item.title,
            description: item.description ?? undefined,
            priority: item.priority,
            dueDate: toDateString(item.dueDate),
            isDone: item.isDone,
          })),
        });
      }
      // -- Sections ---------------------------------------------------------
      case "create_section": {
        const created = await createSectionCore(
          {
            name: z.string().parse(input.name),
            description: optText.parse(input.description) ?? undefined,
            parentId: optText.parse(input.parentSectionId) ?? undefined,
          },
          space,
        );
        return ok({ ok: true, sectionId: created.id });
      }
      case "update_section": {
        const sectionId = z.string().min(1).parse(input.sectionId);
        const current = await db.query.sections.findFirst({
          where: (sections, { eq, and }) =>
            and(eq(sections.id, sectionId), eq(sections.userId, uid)),
          columns: { name: true, description: true, parentId: true, tagId: true },
        });
        if (!current) return fail(`Section ${sectionId} not found`);
        const keep = merger(input);
        await updateSectionCore(
          {
            sectionId,
            name: optText.parse(input.name) ?? current.name,
            description: keep("description", current.description),
            parentId: keep("parentSectionId", current.parentId),
            tagId: current.tagId ?? undefined,
          },
          space,
        );
        return ok({ ok: true, sectionId, name: optText.parse(input.name) ?? current.name });
      }
      case "delete_section": {
        const sectionId = z.string().min(1).parse(input.sectionId);
        await deleteSectionCore(sectionId, space);
        return ok({ ok: true, deleted: sectionId });
      }
      // -- Projects ---------------------------------------------------------
      case "create_project": {
        const created = await createProjectCore(
          {
            name: z.string().parse(input.name),
            description: optText.parse(input.description) ?? undefined,
            sectionId: optText.parse(input.sectionId) ?? undefined,
          },
          space,
        );
        return ok({
          ok: true,
          projectId: created.id,
          note: 'Created with default columns "To Do", "In Progress", "Done"',
        });
      }
      case "update_project": {
        const projectId = z.string().min(1).parse(input.projectId);
        const current = await db.query.projects.findFirst({
          where: (projects, { eq, and }) =>
            and(eq(projects.id, projectId), eq(projects.userId, uid)),
          columns: { name: true, description: true, sectionId: true, tagId: true },
        });
        if (!current) return fail(`Project ${projectId} not found`);
        const keep = merger(input);
        await updateProjectCore(
          {
            projectId,
            name: optText.parse(input.name) ?? current.name,
            description: keep("description", current.description),
            sectionId: keep("sectionId", current.sectionId),
            tagId: current.tagId ?? undefined,
          },
          space,
        );
        return ok({ ok: true, projectId, name: optText.parse(input.name) ?? current.name });
      }
      case "delete_project": {
        const projectId = z.string().min(1).parse(input.projectId);
        await deleteProjectCore(projectId, space);
        return ok({ ok: true, deleted: projectId });
      }
      // -- Columns ------------------------------------------------------------
      case "create_column": {
        const created = await createColumnCore(
          {
            projectId: z.string().parse(input.projectId),
            name: z.string().parse(input.name),
            color: colorClassFromLabel(optText.parse(input.color) ?? undefined) as never,
          },
          space,
        );
        return ok({ ok: true, columnId: created.id });
      }
      case "update_column": {
        const projectId = z.string().min(1).parse(input.projectId);
        const columnId = z.string().min(1).parse(input.columnId);
        const current = await db.query.columns.findFirst({
          where: (columns, { eq, and }) =>
            and(eq(columns.id, columnId), eq(columns.projectId, projectId)),
          columns: { name: true, color: true },
        });
        if (!current) return fail(`Column ${columnId} not found in project ${projectId}`);
        await updateColumnCore(
          {
            projectId,
            columnId,
            name: optText.parse(input.name) ?? current.name,
            color: (colorClassFromLabel(optText.parse(input.color) ?? undefined) ??
              current.color ??
              COLUMN_COLOR_OPTIONS[0]) as never,
          },
          space,
        );
        return ok({ ok: true, columnId, name: optText.parse(input.name) ?? current.name });
      }
      case "delete_column": {
        await deleteColumnCore(
          {
            projectId: z.string().min(1).parse(input.projectId),
            columnId: z.string().min(1).parse(input.columnId),
          },
          space,
        );
        return ok({ ok: true });
      }
      // -- Tasks --------------------------------------------------------------
      case "create_task": {
        const created = await createTaskCore(
          {
            projectId: z.string().parse(input.projectId),
            columnId: z.string().parse(input.columnId),
            title: z.string().parse(input.title),
            shortDescription: optText.parse(input.shortDescription) ?? undefined,
            description: optText.parse(input.description) ?? undefined,
            notes: optText.parse(input.notes) ?? undefined,
            referenceUrl: optText.parse(input.referenceUrl) ?? undefined,
            priority: (optText.parse(input.priority) ?? "MEDIUM") as never,
            dueDate: optText.parse(input.dueDate) ?? undefined,
          },
          space,
        );
        return ok({ ok: true, taskId: created.id });
      }
      case "update_task": {
        const projectId = z.string().min(1).parse(input.projectId);
        const taskId = z.string().min(1).parse(input.taskId);
        const owned = await db.query.projects.findFirst({
          where: (projects, { eq, and }) =>
            and(eq(projects.id, projectId), eq(projects.userId, uid)),
          columns: { id: true },
        });
        if (!owned) return fail(`Project ${projectId} not found`);
        const current = await db.query.tasks.findFirst({
          where: (tasks, { eq, and }) =>
            and(eq(tasks.id, taskId), eq(tasks.projectId, projectId)),
        });
        if (!current) return fail(`Task ${taskId} not found in project ${projectId}`);
        await openTaskTree(current, space);
        const keep = merger(input);
        await updateTaskCore(
          {
            projectId,
            taskId,
            title: optText.parse(input.title) ?? current.title,
            shortDescription: keep("shortDescription", current.shortDescription),
            description: keep("description", current.description),
            notes: keep("notes", current.notes),
            referenceUrl: keep("referenceUrl", current.referenceUrl),
            priority: (optText.parse(input.priority) ?? current.priority) as never,
            columnId: current.columnId,
            dueDate: keep("dueDate", toDateString(current.dueDate)),
            tagId: current.tagId ?? undefined,
          },
          space,
        );
        return ok({ ok: true, taskId, title: optText.parse(input.title) ?? current.title });
      }
      case "delete_task": {
        const projectId = z.string().min(1).parse(input.projectId);
        const taskId = z.string().min(1).parse(input.taskId);
        const about = await taskAbout(projectId, taskId, space);
        await deleteTaskCore({ projectId, taskId }, space);
        return ok({ ok: true, title: about.title });
      }
      case "move_task": {
        const projectId = z.string().min(1).parse(input.projectId);
        const taskId = z.string().min(1).parse(input.taskId);
        const toColumnId = z.string().min(1).parse(input.toColumnId);
        // nullish, not optional: the schema lets the model send null here (see
        // allowNullForOptionals in lib/ai/tool-set.ts) and it does.
        let toIndex = z.number().int().min(0).nullish().parse(input.toIndex) ?? undefined;
        if (toIndex === undefined) {
          const targetTasks = await db.query.tasks.findMany({
            where: (tasks, { eq }) => eq(tasks.columnId, toColumnId),
            columns: { id: true },
          });
          toIndex = targetTasks.length;
        }
        await moveTaskCore({ projectId, taskId, toColumnId, toIndex }, space);
        return ok({ ok: true, taskId, movedToColumnId: toColumnId, ...(await taskAbout(projectId, taskId, space)) });
      }
      // -- Story tasks ----------------------------------------------------------
      case "create_story_task": {
        const created = await createStoryTaskCore(
          {
            projectId: z.string().parse(input.projectId),
            taskId: z.string().parse(input.taskId),
            title: z.string().parse(input.title),
            description: optText.parse(input.description) ?? undefined,
            referenceUrl: optText.parse(input.referenceUrl) ?? undefined,
            priority: (optText.parse(input.priority) ?? "MEDIUM") as never,
            dueDate: optText.parse(input.dueDate) ?? undefined,
          },
          space,
        );
        return ok({ ok: true, storyTaskId: created.id });
      }
      case "create_story_tasks": {
        const projectId = z.string().min(1).parse(input.projectId);
        const taskId = z.string().min(1).parse(input.taskId);
        const items = z
          .array(
            z.object({
              title: z.string(),
              description: optText,
              referenceUrl: optText,
              priority: optText,
              dueDate: optText,
            }),
          )
          .min(1)
          .max(MAX_BULK_STORY_TASKS)
          .parse(input.items);

        // Partial failures are reported rather than thrown, so the model can tell
        // the user exactly which items landed.
        const { ids: storyTaskIds, failures } = await createStoryTasksCore(
          {
            projectId,
            taskId,
            items: items.map((item) => ({
              title: item.title,
              description: item.description ?? undefined,
              referenceUrl: item.referenceUrl ?? undefined,
              priority: (item.priority ?? "MEDIUM") as never,
              dueDate: item.dueDate ?? undefined,
            })),
          },
          space,
        );
        if (failures.length > 0) {
          return fail(
            `Created ${storyTaskIds.length} of ${items.length} checklist items. Failed: ` +
              failures.map((f) => `"${f.title}" (${f.error})`).join("; "),
          );
        }
        return ok({ ok: true, created: storyTaskIds.length, storyTaskIds });
      }
      case "update_story_task": {
        const projectId = z.string().min(1).parse(input.projectId);
        const taskId = z.string().min(1).parse(input.taskId);
        const storyTaskId = z.string().min(1).parse(input.storyTaskId);
        const current = await db.query.storyTasks.findFirst({
          where: (storyTasks, { eq, and }) =>
            and(eq(storyTasks.id, storyTaskId), eq(storyTasks.taskId, taskId)),
        });
        if (!current) return fail(`Checklist item ${storyTaskId} not found`);
        await openTaskTree({ storyTasks: [current] }, space);
        const keep = merger(input);
        await updateStoryTaskCore(
          {
            projectId,
            taskId,
            storyTaskId,
            title: optText.parse(input.title) ?? current.title,
            description: keep("description", current.description),
            priority: (optText.parse(input.priority) ?? current.priority) as never,
            referenceUrl: keep("referenceUrl", current.referenceUrl),
            dueDate: keep("dueDate", toDateString(current.dueDate)),
            tagId: current.tagId ?? undefined,
          },
          space,
        );
        return ok({ ok: true, storyTaskId });
      }
      case "toggle_story_task": {
        await toggleStoryTaskCore(
          {
            projectId: z.string().min(1).parse(input.projectId),
            taskId: z.string().min(1).parse(input.taskId),
            storyTaskId: z.string().min(1).parse(input.storyTaskId),
            isDone: z.boolean().parse(input.isDone),
          },
          space,
        );
        return ok({ ok: true });
      }
      case "delete_story_task": {
        await deleteStoryTaskCore(
          {
            projectId: z.string().min(1).parse(input.projectId),
            taskId: z.string().min(1).parse(input.taskId),
            storyTaskId: z.string().min(1).parse(input.storyTaskId),
          },
          space,
        );
        return ok({ ok: true });
      }
      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (error) {
    if (error instanceof MutationError) {
      return fail(error.message);
    }
    if (error instanceof z.ZodError) {
      return fail(
        `Invalid input: ${error.issues
          .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
          .join("; ")}`,
      );
    }
    console.error(`Chat tool ${name} failed:`, error);
    return fail("The operation failed unexpectedly. Please try again.");
  }
}

const given = (value: unknown) => value !== undefined && value !== null;

// Runs one tool call. A tool that does several jobs is turned into the single
// operations above, stopping at the first that fails.
export async function executeTool(
  name: string,
  rawInput: unknown,
  uid: string,
  // The user's local date, "YYYY-MM-DD", for what counts as overdue.
  today = new Date().toISOString().slice(0, 10),
): Promise<ToolResult> {
  const input = (rawInput ?? {}) as Record<string, unknown>;
  const run = (operation: string, data: Record<string, unknown> = input) =>
    runOperation(operation, data, uid, today);

  switch (name) {
    case "list_workspace": {
      const [sections, projects] = await Promise.all([run("list_sections"), run("list_projects")]);
      if (sections.isError || projects.isError) return sections.isError ? sections : projects;
      return ok({ ...JSON.parse(sections.content), ...JSON.parse(projects.content) });
    }
    case "save_section":
      return run(given(input.sectionId) ? "update_section" : "create_section");
    case "save_project":
      return run(given(input.projectId) ? "update_project" : "create_project");
    case "save_column":
      return run(given(input.columnId) ? "update_column" : "create_column");
    case "save_task": {
      if (!given(input.taskId)) return run("create_task");
      const { columnId, position, projectId, taskId, ...fields } = input;
      // Only a move when nothing else was given.
      const edits = Object.values(fields).some(given);
      if (edits || !given(columnId)) {
        const updated = await run("update_task");
        if (updated.isError || !given(columnId)) return updated;
      }
      return run("move_task", { projectId, taskId, toColumnId: columnId, toIndex: position });
    }
    case "add_checklist_items":
      return run("create_story_tasks");
    case "update_checklist_items": {
      const { projectId, taskId } = input;
      const list = Array.isArray(input.items) ? (input.items as Record<string, unknown>[]) : [];
      if (!list.length || list.length > MAX_BULK_STORY_TASKS) {
        return fail(`Invalid input: items must hold 1 to ${MAX_BULK_STORY_TASKS} entries`);
      }
      const failures: string[] = [];
      for (const { itemId, isDone, ...fields } of list) {
        const target = { projectId, taskId, storyTaskId: itemId };
        let result = Object.values(fields).some(given)
          ? await run("update_story_task", { ...target, ...fields })
          : undefined;
        if (!result?.isError && given(isDone)) {
          result = await run("toggle_story_task", { ...target, isDone });
        }
        if (result?.isError) failures.push(`${String(itemId)} (${result.content})`);
      }
      if (failures.length) {
        return fail(
          `Updated ${list.length - failures.length} of ${list.length} items. Failed: ${failures.join("; ")}`,
        );
      }
      return ok({ ok: true, updated: list.length });
    }
    case "delete_checklist_item":
      return run("delete_story_task", { ...input, storyTaskId: input.itemId });
    case "find_tasks":
    case "get_project_board":
    case "get_task":
    case "delete_section":
    case "delete_project":
    case "delete_column":
    case "delete_task":
      return run(name);
    default:
      return fail(`Unknown tool: ${name}`);
  }
}
