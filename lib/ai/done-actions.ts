import { describeAction } from "@/lib/ai/action-text";
import { storedToolCalls, storedToolResults } from "@/lib/ai/history";
import { currentToolName, MUTATION_TOOL_NAMES } from "@/lib/ai/tool-catalog";

// Retry (CHAT-UI-07) asks again for a message whose reply stopped or failed part
// way. What that reply had finished is remembered here, and the server answers
// a repeat of it with the first result instead of doing it twice.

export type DoneAction = { name: string; args: Record<string, unknown>; result: string };

type Row = { role: string; content: unknown; text: string | null; cutShort: boolean };

// The same call however its fields are ordered; a null field was not given.
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== null && entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([key, entry]) => [key, canonical(entry)]),
  );
}

const keyOf = (name: string, args: unknown) =>
  `${currentToolName(name)} ${JSON.stringify(canonical(args ?? {}))}`;

// A later attempt stores the first result again for each action it repeated.
// Counting both would answer a second, wanted item without making it.
function withoutReplays(later: readonly DoneAction[], earlier: readonly DoneAction[]) {
  const rest = [...later];
  for (const { name, args, result } of earlier) {
    const key = keyOf(name, args);
    const at = rest.findIndex((action) => action.result === result && keyOf(action.name, action.args) === key);
    if (at >= 0) rest.splice(at, 1);
  }
  return rest;
}

// The changes made by the attempts at `message` that end this chat, newest row
// first. A retry of a retry covers every attempt before it.
export function finishedBefore(rows: readonly Row[], message: string): DoneAction[] {
  const results = new Map<string, string>();
  let done: DoneAction[] = [];
  // Held until the question they answered turns out to be this one.
  let attempt: DoneAction[] = [];
  for (const row of rows) {
    if (!row.cutShort) break;
    if (row.role === "user") {
      if (row.text !== message) break;
      done = [...attempt, ...withoutReplays(done, attempt)];
      attempt = [];
      continue;
    }
    for (const result of storedToolResults(row.content)) {
      // A list of which only some items worked reports itself as failed.
      const partly = /^(Created|Updated) [1-9]\d* of /.test(result.text);
      if (!result.approvalId && (!result.isError || partly)) results.set(result.id, result.text);
    }
    for (const call of storedToolCalls(row.content).reverse()) {
      const result = results.get(call.id);
      if (result === undefined || !MUTATION_TOOL_NAMES.has(call.name)) continue;
      attempt.unshift({ name: call.name, args: call.args, result });
    }
  }
  return done;
}

// Answers each finished action once, so that asking on purpose for two of the
// same thing still makes the second.
export function repeatGuard(done: readonly DoneAction[]) {
  const left = new Map<string, string[]>();
  for (const { name, args, result } of done) {
    const key = keyOf(name, args);
    left.set(key, [...(left.get(key) ?? []), result]);
  }
  return (name: string, args: unknown) => left.get(keyOf(name, args))?.shift() ?? null;
}

export function retryNote(done: readonly DoneAction[]) {
  if (!done.length) return "";
  const lines = done.map(
    ({ name, args, result }) =>
      `- ${describeAction({ name, args, result, state: "ok" }).text} ${result.slice(0, 300)}`,
  );
  return `This message is a retry: the reply to it was cut short. These parts are already done. Do not do them again, use their ids, and do only what is left:\n${lines.join("\n")}`;
}
