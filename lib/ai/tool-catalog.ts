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
      { name: "list_workspace", label: "List workspace", activity: "Reading the workspace…", blurb: "Every section, project and column." },
      { name: "find_tasks", label: "Find tasks", activity: "Searching tasks…", blurb: "Search every board by text, date, status or priority." },
      { name: "get_project_board", label: "Read board", activity: "Reading board…", blurb: "One board's columns and all of its tasks." },
      { name: "get_task", label: "Read task", activity: "Reading task…", blurb: "One task in full, including its checklist." },
    ],
  },
  {
    category: "Sections",
    tools: [
      { name: "save_section", label: "Create or edit section", activity: "Saving section…", blurb: "Add, rename or re-parent a section." },
      { name: "delete_section", label: "Delete section", activity: "Deleting section…", blurb: "Remove a section permanently." },
    ],
  },
  {
    category: "Projects",
    tools: [
      { name: "save_project", label: "Create or edit project", activity: "Saving project…", blurb: "Add, rename or move a board." },
      { name: "delete_project", label: "Delete project", activity: "Deleting project…", blurb: "Remove a board and everything on it." },
    ],
  },
  {
    category: "Columns & status",
    tools: [
      { name: "save_column", label: "Create or edit column", activity: "Saving column…", blurb: "Add, rename or recolor a status column." },
      { name: "delete_column", label: "Delete column", activity: "Deleting column…", blurb: "Remove a status column." },
    ],
  },
  {
    category: "Tasks",
    tools: [
      { name: "save_task", label: "Create, edit or move task", activity: "Saving task…", blurb: "Add a card, edit it or change its status." },
      { name: "delete_task", label: "Delete task", activity: "Deleting task…", blurb: "Remove a card and its checklist." },
    ],
  },
  {
    category: "Checklist items",
    tools: [
      { name: "add_checklist_items", label: "Add checklist items", activity: "Adding checklist items…", blurb: "Add up to 25 items in one go." },
      { name: "update_checklist_items", label: "Update checklist items", activity: "Updating checklist…", blurb: "Edit items or mark them done." },
      { name: "delete_checklist_item", label: "Delete checklist item", activity: "Deleting checklist item…", blurb: "Remove a checklist item." },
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

// The names each tool was known by before similar ones were merged. Saved chats,
// saved preferences and installed Android apps still use them.
const FORMER_NAMES: Record<string, string[]> = {
  list_workspace: ["list_sections", "list_projects"],
  // New, so an older app that may read boards may also search them.
  find_tasks: ["get_project_board"],
  save_section: ["create_section", "update_section"],
  save_project: ["create_project", "update_project"],
  save_column: ["create_column", "update_column"],
  save_task: ["create_task", "update_task", "move_task"],
  add_checklist_items: ["create_story_task", "create_story_tasks"],
  update_checklist_items: ["update_story_task", "toggle_story_task"],
  delete_checklist_item: ["delete_story_task"],
};

// Former names that are not also a tool today.
const retiredNames = (name: string) =>
  (FORMER_NAMES[name] ?? []).filter((former) => !ALL_TOOL_NAMES.includes(former));

const isRetired = (name: string) =>
  Object.values(FORMER_NAMES).some((former) => former.includes(name)) && !ALL_TOOL_NAMES.includes(name);

export const currentToolName = (name: string) =>
  ALL_TOOL_NAMES.includes(name)
    ? name
    : (ALL_TOOL_NAMES.find((current) => retiredNames(current).includes(name)) ?? name);

// What a tool switch turns on or off: the tool and the names it replaced.
export const withFormerNames = (name: string) => [name, ...retiredNames(name)];

// The tools a request's list allows. A list with retired names comes from an
// older app, where a merged tool needs everything it replaced to be on.
export function resolveEnabledTools(names: readonly string[]): string[] {
  const set = new Set(names);
  const older = names.some(isRetired);
  return ALL_TOOL_NAMES.filter(
    (name) =>
      set.has(name) || (older && FORMER_NAMES[name]?.every((former) => set.has(former))),
  );
}

// A saved "off" list, in today's names and the retired ones, which older apps
// look for. Switching off any part of a merged tool switches the whole of it off.
export function resolveDisabledTools(names: readonly string[]): string[] {
  const set = new Set(names);
  return ALL_TOOL_NAMES.filter(
    (name) => set.has(name) || retiredNames(name).some((former) => set.has(former)),
  ).flatMap(withFormerNames);
}

export function toolMetaFor(toolName: string): ToolMeta | undefined {
  const name = currentToolName(toolName);
  return ALL_TOOL_METAS.find((tool) => tool.name === name);
}

export function categoryFor(toolName: string): string | undefined {
  const name = currentToolName(toolName);
  return TOOL_CATALOG.find((group) => group.tools.some((tool) => tool.name === name))?.category;
}

export function activityLabelFor(toolName: string) {
  return toolMetaFor(toolName)?.activity ?? "Working…";
}

export const READ_TOOL_NAMES = ["list_workspace", "find_tasks", "get_project_board", "get_task"];

// Includes retired names, which saved chats still hold.
export const MUTATION_TOOL_NAMES = new Set(
  ALL_TOOL_NAMES.filter((name) => !READ_TOOL_NAMES.includes(name)).flatMap(withFormerNames),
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
