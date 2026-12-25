import type { ToolCallRecord } from "@/lib/ai/tool-set";
import { MUTATION_TOOL_NAMES, toolMetaFor } from "@/lib/ai/tool-catalog";

// Said when a reply gives up part way (CHAT-LIMIT-02), so the user knows what
// was and was not done.
export function doneSummary(calls: ReadonlyMap<string, ToolCallRecord>) {
  const done = [...calls.values()]
    .filter((call) => call.ok && !call.approval && MUTATION_TOOL_NAMES.has(call.name))
    .map((call) => {
      const args = (call.input ?? {}) as { title?: unknown; name?: unknown };
      const about = args.title ?? args.name;
      const label = toolMetaFor(call.name)?.label ?? call.name;
      return typeof about === "string" ? `${label} “${about}”` : label;
    });
  return done.length
    ? `Done before it stopped: ${done.join(", ")}. Anything else you asked for was not done.`
    : "Nothing was changed.";
}
