import { describeAction } from "@/lib/ai/action-text";
import type { ToolCallRecord } from "@/lib/ai/tool-set";
import { MUTATION_TOOL_NAMES } from "@/lib/ai/tool-catalog";

// Said when a reply gives up part way (CHAT-LIMIT-02), so the user knows what
// was and was not done.
export function doneSummary(calls: ReadonlyMap<string, ToolCallRecord>) {
  const done = [...calls.values()]
    .filter((call) => call.ok && !call.approval && MUTATION_TOOL_NAMES.has(call.name))
    .map(({ name, input, result }) => {
      const args = (input ?? {}) as Record<string, unknown>;
      return `• ${describeAction({ name, args, result, state: "ok" }).text}`;
    });
  return done.length
    ? `Done before it stopped:\n${done.join("\n")}\nAnything else you asked for was not done.`
    : "Nothing was changed.";
}
