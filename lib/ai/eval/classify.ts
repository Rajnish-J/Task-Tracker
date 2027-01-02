import { OPEN_TRACKER, trackerOf } from "@/lib/ai/tool-catalog";

// The action behind a tool call, whatever the tool is called.
export function actionOf(name: string, args: Record<string, unknown> = {}): string {
  if (name === OPEN_TRACKER) return `open:${String(args.tracker)}`;
  // The health and finance tools have had one name each.
  const tracker = trackerOf(name);
  if (tracker === "health" || tracker === "finance") return name;
  if (name === "find_tasks") return "find";
  if (name === "get_task" || name === "get_project_board" || name.startsWith("list_")) return "read";
  if (name === "move_task") return "move:task";
  if (name.includes("story") || name.includes("checklist")) {
    if (name.startsWith("delete")) return "delete:item";
    return name.startsWith("create") || name.startsWith("add") ? "create:item" : "update:item";
  }
  const [verb, entity] = name.split("_");
  if (verb !== "save") return `${verb}:${entity}`;
  if (!args[`${entity}Id`]) return `create:${entity}`;
  // A save that names a column for an existing task moves it.
  return entity === "task" && args.columnId ? "move:task" : `update:${entity}`;
}
