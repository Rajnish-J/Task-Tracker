// Client-safe tool metadata (no server imports) — shared by the chat UI
// (Tools dialog, tool-call rows) and the server (activity labels, mutation
// detection). The actual tool schemas + executor live in lib/ai/tools.ts,
// which imports the database and must stay server-only.

export type ToolMeta = {
  name: string;
  label: string;
  activity: string;
  // One line for the tools dialog. Deliberately a short summary rather than the
  // model-facing description in lib/ai/tools.ts — that one is written to steer
  // the model, not to be read by a person.
  blurb: string;
};

export const TOOL_CATALOG: { category: string; tools: ToolMeta[] }[] = [
  {
    category: "Read",
    tools: [
      {
        name: "list_sections",
        label: "List sections",
        activity: "Reading sections…",
        blurb: "Every section, with its parent.",
      },
      {
        name: "list_projects",
        label: "List projects",
        activity: "Reading projects…",
        blurb: "Every project, with its section and columns.",
      },
      {
        name: "find_tasks",
        label: "Find tasks",
        activity: "Searching tasks…",
        blurb: "Search every board by text, date, status or priority.",
      },
      {
        name: "get_project_board",
        label: "Read board",
        activity: "Reading board…",
        blurb: "One board's columns and all of its tasks.",
      },
      {
        name: "get_task",
        label: "Read task",
        activity: "Reading task…",
        blurb: "One task in full, including its checklist.",
      },
    ],
  },
  {
    category: "Sections",
    tools: [
      {
        name: "create_section",
        label: "Create section",
        activity: "Creating section…",
        blurb: "Add a folder that groups projects.",
      },
      {
        name: "update_section",
        label: "Update section",
        activity: "Updating section…",
        blurb: "Rename, re-describe or re-parent a section.",
      },
      {
        name: "delete_section",
        label: "Delete section",
        activity: "Deleting section…",
        blurb: "Remove a section permanently.",
      },
    ],
  },
  {
    category: "Projects",
    tools: [
      {
        name: "create_project",
        label: "Create project",
        activity: "Creating project…",
        blurb: "Add a kanban board.",
      },
      {
        name: "update_project",
        label: "Update project",
        activity: "Updating project…",
        blurb: "Rename, re-describe or move a project.",
      },
      {
        name: "delete_project",
        label: "Delete project",
        activity: "Deleting project…",
        blurb: "Remove a board and everything on it.",
      },
    ],
  },
  {
    category: "Columns & status",
    tools: [
      {
        name: "create_column",
        label: "Create column",
        activity: "Creating column…",
        blurb: "Add a status column to a board.",
      },
      {
        name: "update_column",
        label: "Update column",
        activity: "Updating column…",
        blurb: "Rename or recolor a status column.",
      },
      {
        name: "delete_column",
        label: "Delete column",
        activity: "Deleting column…",
        blurb: "Remove a status column.",
      },
      {
        name: "move_task",
        label: "Move task / change status",
        activity: "Moving task…",
        blurb: "Move a card to another column or position.",
      },
    ],
  },
  {
    category: "Tasks",
    tools: [
      {
        name: "create_task",
        label: "Create task",
        activity: "Creating task…",
        blurb: "Add a card to a board column.",
      },
      {
        name: "update_task",
        label: "Update task",
        activity: "Updating task…",
        blurb: "Edit a card's title, details, priority or due date.",
      },
      {
        name: "delete_task",
        label: "Delete task",
        activity: "Deleting task…",
        blurb: "Remove a card and its checklist.",
      },
    ],
  },
  {
    category: "Checklist items",
    tools: [
      {
        name: "create_story_task",
        label: "Add checklist item",
        activity: "Adding checklist item…",
        blurb: "Add one item to a card's checklist.",
      },
      {
        name: "create_story_tasks",
        label: "Add checklist items (bulk)",
        activity: "Adding checklist items…",
        blurb: "Add up to 25 checklist items in one call.",
      },
      {
        name: "update_story_task",
        label: "Update checklist item",
        activity: "Updating checklist item…",
        blurb: "Edit a checklist item's title or details.",
      },
      {
        name: "toggle_story_task",
        label: "Check/uncheck item",
        activity: "Toggling checklist item…",
        blurb: "Mark a checklist item done or not done.",
      },
      {
        name: "delete_story_task",
        label: "Delete checklist item",
        activity: "Deleting checklist item…",
        blurb: "Remove a checklist item.",
      },
    ],
  },
];

// Lucide icon names per category, kept out of TOOL_CATALOG so the catalog stays
// plain data importable from server code. The dialog maps these to components.
export const CATEGORY_ICONS: Record<string, string> = {
  Read: "BookOpen",
  Sections: "FolderTree",
  Projects: "FolderKanban",
  "Columns & status": "Columns3",
  Tasks: "ListChecks",
  "Checklist items": "SquareCheckBig",
};

const ALL_TOOL_METAS = TOOL_CATALOG.flatMap((group) => group.tools);

export const ALL_TOOL_NAMES = ALL_TOOL_METAS.map((tool) => tool.name);

export function toolMetaFor(toolName: string): ToolMeta | undefined {
  return ALL_TOOL_METAS.find((tool) => tool.name === toolName);
}

export function categoryFor(toolName: string): string | undefined {
  return TOOL_CATALOG.find((group) => group.tools.some((tool) => tool.name === toolName))
    ?.category;
}

export function activityLabelFor(toolName: string) {
  return toolMetaFor(toolName)?.activity ?? "Working…";
}

export const READ_TOOL_NAMES = [
  "list_sections",
  "list_projects",
  "find_tasks",
  "get_project_board",
  "get_task",
];

export const MUTATION_TOOL_NAMES = new Set(
  ALL_TOOL_NAMES.filter((name) => !READ_TOOL_NAMES.includes(name)),
);

// -- Call rendering ---------------------------------------------------------

// How a tool call reads in its collapsed row: create_task(title="Ship v2", …).
const SIG_MAX_ARGS = 4;
const SIG_VALUE_CHARS = 32;

function clipMiddle(value: string, max: number) {
  return value.length <= max ? value : `${value.slice(0, max - 5)}…${value.slice(-4)}`;
}

function signatureValue(value: unknown): string {
  if (typeof value === "string") return JSON.stringify(clipMiddle(value, SIG_VALUE_CHARS));
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return `[${value.length}]`;
  return "{…}";
}

export function formatToolSignature(toolName: string, args: unknown): string {
  if (!args || typeof args !== "object" || Array.isArray(args)) return `${toolName}()`;
  const entries = Object.entries(args as Record<string, unknown>).filter(
    ([, value]) => value !== undefined && value !== null,
  );
  const shown = entries
    .slice(0, SIG_MAX_ARGS)
    .map(([key, value]) => `${key}=${signatureValue(value)}`);
  if (entries.length > shown.length) shown.push(`…+${entries.length - shown.length}`);
  return `${toolName}(${shown.join(", ")})`;
}

// -- Argument clipping ------------------------------------------------------

// Arguments are streamed to the browser so a tool row can show what was called.
// The only realistic offender is create_story_tasks.items (up to 25 items with
// 600-char descriptions ≈ 20KB), so clip by size rather than dropping fields.
const MAX_ARGS_CHARS = 4_000;
const CLIPPED_STRING_CHARS = 200;
const CLIPPED_ARRAY_ITEMS = 10;

export function clipArgs(input: unknown): { args: Record<string, unknown>; truncated: boolean } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { args: {}, truncated: false };
  }
  const args = input as Record<string, unknown>;
  if (JSON.stringify(args).length <= MAX_ARGS_CHARS) return { args, truncated: false };

  const clipped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === "string" && value.length > CLIPPED_STRING_CHARS) {
      clipped[key] = `${value.slice(0, CLIPPED_STRING_CHARS)}…`;
    } else if (Array.isArray(value) && value.length > CLIPPED_ARRAY_ITEMS) {
      clipped[key] = [
        ...value.slice(0, CLIPPED_ARRAY_ITEMS),
        `…+${value.length - CLIPPED_ARRAY_ITEMS} more`,
      ];
    } else {
      clipped[key] = value;
    }
  }
  return { args: clipped, truncated: true };
}
