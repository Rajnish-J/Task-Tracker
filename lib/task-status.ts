// Pure, so the Android app can share it.

// Map a column name to a normalized status key. Column names are user-editable,
// so we match the default lane names case-insensitively and fall back to "other".
export function statusKeyFromColumnName(name: string): "todo" | "inProgress" | "review" | "done" | "other" {
  const normalized = name.trim().toLowerCase();
  if (normalized === "to do" || normalized === "todo" || normalized === "backlog") return "todo";
  if (normalized === "in progress" || normalized === "doing") return "inProgress";
  if (normalized === "review" || normalized === "in review") return "review";
  if (normalized === "done" || normalized === "completed") return "done";
  return "other";
}
