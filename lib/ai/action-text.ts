// What an assistant action did, in plain words, for the web and Android
// (CHAT-UI-01). No tool names and no ids: those are in the row's details.
import type { ToolCallView } from "@/lib/ai/chat-types";
import { currentToolName, toolMetaFor } from "@/lib/ai/tool-catalog";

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

  switch (name) {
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
