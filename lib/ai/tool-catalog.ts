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

// The three trackers the assistant works in. The Android app knows only tasks.
export const TRACKERS = ["tasks", "health", "finance"] as const;
export type Tracker = (typeof TRACKERS)[number];

// The trackers whose data is sent to the AI only after the user allows it.
export const CONSENT_TRACKERS = ["health", "finance"] as const satisfies readonly Tracker[];
export type ConsentTracker = (typeof CONSENT_TRACKERS)[number];

export const TRACKER_LABELS: Record<Tracker, string> = {
  tasks: "Tasks",
  health: "Health",
  finance: "Finance",
};

// The tracker a web page belongs to. None on /chat, which belongs to all.
export const trackerOfPage = (pathname: string): Tracker | undefined =>
  CONSENT_TRACKERS.find((tracker) => pathname === `/${tracker}` || pathname.startsWith(`/${tracker}/`)) ??
  (pathname.startsWith("/chat") ? undefined : "tasks");

// The full chat page of the tracker a page belongs to. Health and Finance have
// their own, so that opening a chat does not leave the tracker.
export function chatPathOf(pathname: string) {
  const tracker = CONSENT_TRACKERS.find((name) => name === trackerOfPage(pathname));
  return tracker ? `/${tracker}/chat` : "/chat";
}

// Whether a page is a full chat page itself, or the list of chats.
export const isChatPage = (pathname: string) => /^\/(health\/|finance\/)?chats?(\/|$)/.test(pathname);

type ToolGroup = { category: string; tools: ToolMeta[] };

// The task tools. Installed Android apps list exactly these, by this name.
export const TOOL_CATALOG: ToolGroup[] = [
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

const HEALTH_CATALOG: ToolGroup[] = [
  {
    category: "Health: read",
    tools: [
      { name: "get_health_day", label: "Read a day", activity: "Reading your day…", blurb: "Meals, water, activity and weight of one day." },
      { name: "get_health_report", label: "Read trends", activity: "Reading your trends…", blurb: "Averages, goal progress and insights." },
      { name: "get_weight_history", label: "Read weight history", activity: "Reading your weigh-ins…", blurb: "Weigh-ins over a period." },
      { name: "find_foods", label: "Find foods", activity: "Searching foods…", blurb: "Search the food catalog and your own foods." },
    ],
  },
  {
    category: "Health: log",
    tools: [
      { name: "log_meal", label: "Log a meal", activity: "Logging the meal…", blurb: "Log a meal with one or more foods." },
      { name: "update_food_entry", label: "Edit a food entry", activity: "Updating the entry…", blurb: "Change an amount or move it to another meal." },
      { name: "repeat_meals", label: "Repeat meals", activity: "Copying meals…", blurb: "Copy one day's meals to another day." },
      { name: "save_water", label: "Log or edit water", activity: "Saving water…", blurb: "Add a drink or correct its amount." },
      { name: "save_activity", label: "Log or edit activity", activity: "Saving activity…", blurb: "Add or edit steps or a workout." },
      { name: "log_weight", label: "Log weight", activity: "Saving the weigh-in…", blurb: "Save a weigh-in and body measurements." },
    ],
  },
  {
    category: "Health: manage",
    tools: [
      { name: "save_custom_food", label: "Create or edit own food", activity: "Saving the food…", blurb: "Add or edit one of your own foods." },
      { name: "update_health_targets", label: "Change targets", activity: "Updating targets…", blurb: "Calorie, nutrient, water and step targets." },
      { name: "delete_health_entry", label: "Delete a health entry", activity: "Deleting the entry…", blurb: "Asks you first. Meals, drinks, activity or weigh-ins." },
    ],
  },
];

const FINANCE_CATALOG: ToolGroup[] = [
  {
    category: "Finance: read",
    tools: [
      { name: "get_finance_overview", label: "Read a month", activity: "Reading the month…", blurb: "Income, spending, balance and what is due." },
      { name: "find_transactions", label: "Find transactions", activity: "Searching transactions…", blurb: "Search by text, date, account or category." },
      { name: "get_spending_report", label: "Read spending report", activity: "Reading your spending…", blurb: "Spending by category, trends and top spends." },
      { name: "get_budgets", label: "Read budgets", activity: "Reading budgets…", blurb: "Budget, spent and left per category." },
      { name: "get_accounts", label: "Read accounts", activity: "Reading accounts…", blurb: "Your accounts and their balances." },
      { name: "get_recurring", label: "Read recurring items", activity: "Reading recurring items…", blurb: "Recurring rules and what is due." },
    ],
  },
  {
    category: "Finance: transactions",
    tools: [
      { name: "add_transactions", label: "Add transactions", activity: "Preparing transactions…", blurb: "Asks you first. Expenses, incomes and transfers." },
      { name: "update_transaction", label: "Edit a transaction", activity: "Preparing the edit…", blurb: "Asks you first. Change one transaction." },
      { name: "recategorize_transactions", label: "Recategorize transactions", activity: "Preparing the move…", blurb: "Asks you first. Move many to a category or account." },
    ],
  },
  {
    category: "Finance: manage",
    tools: [
      { name: "set_budgets", label: "Set budgets", activity: "Preparing budgets…", blurb: "Asks you first. Default or for one month." },
      { name: "save_recurring_rule", label: "Create or edit recurring rule", activity: "Preparing the rule…", blurb: "Asks you first. Monthly rent, salary and so on." },
      { name: "run_recurring", label: "Post, skip or pause recurring", activity: "Preparing the recurring item…", blurb: "Asks you first. Act on a recurring rule." },
      { name: "save_category", label: "Create or edit category", activity: "Preparing the category…", blurb: "Asks you first. Add or rename a category." },
      { name: "save_account", label: "Create or edit account", activity: "Preparing the account…", blurb: "Asks you first. Add or edit an account." },
      { name: "reconcile_account", label: "Match an account balance", activity: "Preparing the match…", blurb: "Asks you first. Correct a balance to the real one." },
      { name: "delete_finance_item", label: "Delete a finance item", activity: "Preparing the delete…", blurb: "Asks you first. Transactions, budgets, rules and more." },
    ],
  },
];

// Every tracker's tools, for the web's Tools dialog.
export const TRACKER_CATALOGS: Record<Tracker, ToolGroup[]> = {
  tasks: TOOL_CATALOG,
  health: HEALTH_CATALOG,
  finance: FINANCE_CATALOG,
};

// Gets another tracker ready part way through a reply. Not in the dialog: it
// only ever opens what the user's own switches allow.
export const OPEN_TRACKER = "open_tracker";
const OPEN_TRACKER_META: ToolMeta = {
  name: OPEN_TRACKER,
  label: "Open a tracker",
  activity: "Opening the tracker…",
  blurb: "Gets another tracker's tools ready.",
};

// Lucide icon names per category, kept out of TOOL_CATALOG so the catalog stays
// plain data importable from server code. The dialog maps these to components.
export const CATEGORY_ICONS: Record<string, string> = {
  Read: "BookOpen",
  Sections: "FolderTree",
  Projects: "FolderKanban",
  "Columns & status": "Columns3",
  Tasks: "ListChecks",
  "Checklist items": "SquareCheckBig",
  "Health: read": "HeartPulse",
  "Health: log": "Utensils",
  "Health: manage": "Target",
  "Finance: read": "ChartPie",
  "Finance: transactions": "ReceiptIndianRupee",
  "Finance: manage": "Wallet",
};

const namesOf = (groups: readonly ToolGroup[]) => groups.flatMap((group) => group.tools.map((tool) => tool.name));

// The task tools, which are all an installed Android app counts and sends.
export const ALL_TOOL_NAMES = namesOf(TOOL_CATALOG);

export const TRACKER_TOOL_NAMES: Record<Tracker, string[]> = {
  tasks: ALL_TOOL_NAMES,
  health: namesOf(HEALTH_CATALOG),
  finance: namesOf(FINANCE_CATALOG),
};

// Every tool with a switch, in all three trackers.
export const EVERY_TOOL_NAME = TRACKERS.flatMap((tracker) => TRACKER_TOOL_NAMES[tracker]);

const ALL_GROUPS = TRACKERS.flatMap((tracker) => TRACKER_CATALOGS[tracker]);
const ALL_TOOL_METAS = [...ALL_GROUPS.flatMap((group) => group.tools), OPEN_TRACKER_META];

// The tracker a tool belongs to, by its current or a former name.
export function trackerOf(toolName: string): Tracker | undefined {
  const name = currentToolName(toolName);
  return TRACKERS.find((tracker) => TRACKER_TOOL_NAMES[tracker].includes(name));
}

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
  return EVERY_TOOL_NAME.filter(
    (name) =>
      set.has(name) || (older && FORMER_NAMES[name]?.every((former) => set.has(former))),
  );
}

// A saved "off" list, in today's names and the retired ones, which older apps
// look for. Switching off any part of a merged tool switches the whole of it off.
export function resolveDisabledTools(names: readonly string[]): string[] {
  const set = new Set(names);
  return EVERY_TOOL_NAME.filter(
    (name) => set.has(name) || retiredNames(name).some((former) => set.has(former)),
  ).flatMap(withFormerNames);
}

export function toolMetaFor(toolName: string): ToolMeta | undefined {
  const name = currentToolName(toolName);
  return ALL_TOOL_METAS.find((tool) => tool.name === name);
}

export function categoryFor(toolName: string): string | undefined {
  const name = currentToolName(toolName);
  return ALL_GROUPS.find((group) => group.tools.some((tool) => tool.name === name))?.category;
}

export function activityLabelFor(toolName: string) {
  return toolMetaFor(toolName)?.activity ?? "Working…";
}

// The tools that change nothing. The rest refresh the page behind the chat.
export const READ_TOOL_NAMES = [
  "list_workspace", "find_tasks", "get_project_board", "get_task",
  ...namesOf([HEALTH_CATALOG[0]]),
  ...namesOf([FINANCE_CATALOG[0]]),
];

// Includes retired names, which saved chats still hold.
export const MUTATION_TOOL_NAMES = new Set(
  EVERY_TOOL_NAME.filter((name) => !READ_TOOL_NAMES.includes(name)).flatMap(withFormerNames),
);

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
