// What an assistant action did, in plain words, for the web and Android
// (CHAT-UI-01). No tool names and no ids: those are in the row's details.
import type { ToolCallView } from "@/lib/ai/chat-types";
import { currentToolName, toolMetaFor, TRACKER_LABELS, TRACKERS } from "@/lib/ai/tool-catalog";

type Call = Pick<ToolCallView, "name" | "args" | "state" | "result" | "approval">;

// `path` is the page to open: the board, with the task if there is one.
export type ActionText = { text: string; path?: string };

const str = (value: unknown) => (typeof value === "string" && value.trim() ? value : undefined);

// A field of the result. A long result is cut short and no longer parses, so
// the first use of the field is looked for in the text instead.
function resultField(result: string | null, key: string): string | undefined {
  if (!result?.startsWith("{")) return undefined;
  try {
    return str((JSON.parse(result) as Record<string, unknown>)[key]);
  } catch {
    const found = new RegExp(`"${key}":("(?:[^"\\\\]|\\\\.)*")`).exec(result);
    return found ? str(JSON.parse(found[1])) : undefined;
  }
}

// Verbs as [done, running, failed].
const CREATE = ["Created", "Creating", "Could not create"];
const UPDATE = ["Updated", "Updating", "Could not update"];
const MOVE = ["Moved", "Moving", "Could not move"];
const DELETE = ["Deleted", "Deleting", "Could not delete"];
const ADD = ["Added", "Adding", "Could not add all"];
const READ = ["Looked at", "Looking at", "Could not open"];

const LOG = ["Logged", "Logging", "Could not log"];
const SAVE = ["Saved", "Saving", "Could not save"];
// A finance change is a card, so its own line is only seen before or without it.
const PREPARE = ["Prepared", "Preparing", "Could not prepare"];

// The health and finance actions whose words do not depend on what was sent.
const TRACKER_ACTIONS: Record<string, { verbs: string[]; what: string; path?: string }> = {
  get_health_day: { verbs: READ, what: "your day", path: "/health" },
  get_health_report: { verbs: READ, what: "your health trends", path: "/health" },
  get_weight_history: { verbs: READ, what: "your weigh-ins", path: "/health/weight" },
  find_foods: { verbs: ["Searched", "Searching", "Could not search"], what: "foods" },
  update_food_entry: { verbs: UPDATE, what: "food entry", path: "/health/calories" },
  repeat_meals: { verbs: ["Copied", "Copying", "Could not copy"], what: "meals", path: "/health/calories" },
  log_weight: { verbs: LOG, what: "weigh-in", path: "/health/weight" },
  update_health_targets: { verbs: UPDATE, what: "daily targets", path: "/health/settings" },
  delete_health_entry: { verbs: DELETE, what: "health entry", path: "/health" },
  get_finance_overview: { verbs: READ, what: "your month", path: "/finance" },
  get_spending_report: { verbs: READ, what: "your spending", path: "/finance/reports" },
  get_budgets: { verbs: READ, what: "your budgets", path: "/finance/budgets" },
  get_accounts: { verbs: READ, what: "your accounts", path: "/finance/accounts" },
  get_recurring: { verbs: READ, what: "your recurring items", path: "/finance/recurring" },
  add_transactions: { verbs: PREPARE, what: "new transactions" },
  update_transaction: { verbs: PREPARE, what: "transaction edit" },
  recategorize_transactions: { verbs: PREPARE, what: "transaction move" },
  set_budgets: { verbs: PREPARE, what: "budgets" },
  save_recurring_rule: { verbs: PREPARE, what: "recurring rule" },
  run_recurring: { verbs: PREPARE, what: "recurring item" },
  save_category: { verbs: PREPARE, what: "category" },
  save_account: { verbs: PREPARE, what: "account" },
  reconcile_account: { verbs: PREPARE, what: "balance match" },
  delete_finance_item: { verbs: PREPARE, what: "delete" },
};

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export function describeAction(call: Call): ActionText {
  if (call.approval) return { text: call.approval.title };

  const { args, result, state } = call;
  const name = currentToolName(call.name);
  const arg = (key: string) => str(args[key]);
  const field = (key: string) => resultField(result, key);
  const say = ([done, running, failed]: string[], what: string, title?: string) => {
    const verb = state === "ok" ? done : state === "running" ? running : failed;
    return `${verb} ${what}${title ? `: ${title}` : ""}`;
  };

  const projectId = arg("projectId") ?? field("projectId");
  const taskId = arg("taskId") ?? field("taskId");
  const board = state === "ok" && projectId ? `/projects/${projectId}` : undefined;
  const task = board && taskId ? `${board}?task=${taskId}` : board;

  // Tools that save under one name: an id means the thing was already there.
  const isNew = (id: string) => (call.name === name ? !arg(id) : call.name.startsWith("create_"));

  if (Object.hasOwn(TRACKER_ACTIONS, name)) {
    const { verbs, what, path } = TRACKER_ACTIONS[name];
    return { text: say(verbs, what), path: state === "ok" ? path : undefined };
  }
  const done = (path: string) => (state === "ok" ? path : undefined);

  switch (name) {
    case "log_meal":
      return { text: say(LOG, arg("mealType") ?? "meal"), path: done("/health/calories") };
    case "save_water": {
      const amount = typeof args.amountMl === "number" ? `${args.amountMl} ml of water` : "water";
      return { text: say(arg("waterId") ? UPDATE : LOG, amount), path: done("/health/water") };
    }
    case "save_activity":
      return { text: say(arg("activityId") ? UPDATE : LOG, "activity"), path: done("/health/activity") };
    case "save_custom_food":
      return { text: say(SAVE, "food", arg("name") ?? field("name")), path: done("/health/settings/foods") };
    case "find_transactions": {
      if (state === "running") return { text: "Searching transactions" };
      if (state === "error") return { text: "Could not search transactions" };
      const total = Number(/"total":(\d+)/.exec(result ?? "")?.[1]);
      return {
        text: Number.isNaN(total) ? "Searched transactions" : `Found ${count(total, "transaction")}`,
        path: "/finance/transactions",
      };
    }
    case "open_tracker": {
      const tracker = TRACKERS.find((entry) => entry === arg("tracker"));
      const label = tracker ? TRACKER_LABELS[tracker] : "another tracker";
      // The user has not allowed it: the notice below the line asks them.
      if (field("notAllowed")) return { text: `Needs your permission for ${label}` };
      return { text: say(["Opened", "Opening", "Could not open"], label) };
    }
    case "save_section": {
      const sectionId = arg("sectionId") ?? field("sectionId");
      return {
        text: say(isNew("sectionId") ? CREATE : UPDATE, "section", arg("name") ?? field("name")),
        path: state === "ok" && sectionId ? `/sections/${sectionId}` : undefined,
      };
    }
    case "save_project":
      return {
        text: say(isNew("projectId") ? CREATE : UPDATE, "project", arg("name") ?? field("name")),
        path: board,
      };
    case "save_column":
      return {
        text: say(isNew("columnId") ? CREATE : UPDATE, "column", arg("name") ?? field("name")),
        path: board,
      };
    case "save_task": {
      const title = arg("title") ?? field("title");
      if (isNew("taskId")) return { text: say(CREATE, "task", title), path: task };
      const status = field("status");
      const onlyMoved =
        call.name === "move_task" ||
        (Boolean(arg("columnId")) &&
          Object.entries(args).every(
            ([key, value]) =>
              value == null || ["projectId", "taskId", "columnId", "position"].includes(key),
          ));
      const text = say(onlyMoved ? MOVE : UPDATE, "task", title);
      return { text: onlyMoved && status ? `${text} → ${status}` : text, path: task };
    }
    case "delete_section":
      return { text: say(DELETE, "section") };
    case "delete_project":
      return { text: say(DELETE, "project") };
    case "delete_column":
      return { text: say(DELETE, "column"), path: board };
    case "delete_task":
      return { text: say(DELETE, "task", field("title")), path: board };
    case "add_checklist_items": {
      const items = Array.isArray(args.items) ? args.items.length : 1;
      return { text: say(ADD, count(items, "checklist item"), arg("title")), path: task };
    }
    case "update_checklist_items": {
      const items = Array.isArray(args.items) ? args.items.length : 1;
      return { text: say(UPDATE, count(items, "checklist item")), path: task };
    }
    case "delete_checklist_item":
      return { text: say(DELETE, "checklist item"), path: task };
    case "get_project_board":
      return { text: say(READ, "board", field("name")), path: board };
    case "get_task":
      return { text: say(READ, "task", field("title")), path: task };
    case "list_workspace":
      return { text: say(READ, "your workspace") };
    case "find_tasks": {
      if (state === "running") return { text: "Searching tasks" };
      if (state === "error") return { text: "Could not search tasks" };
      const total = Number(/"total":(\d+)/.exec(result ?? "")?.[1]);
      return { text: Number.isNaN(total) ? "Searched tasks" : `Found ${count(total, "task")}` };
    }
    default:
      return { text: toolMetaFor(call.name)?.label ?? "Action" };
  }
}

// The state in a word, for screen readers and beside the icon.
export function actionState(call: Call): "Running" | "Done" | "Failed" | "Waiting for you" {
  if (call.approval?.status === "pending") return "Waiting for you";
  if (call.state === "running") return "Running";
  return call.state === "error" ? "Failed" : "Done";
}
