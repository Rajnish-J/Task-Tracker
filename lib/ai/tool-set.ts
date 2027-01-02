import type { JSONSchema7, JSONSchema7Definition } from "@ai-sdk/provider";
import { jsonSchema, tool, type ToolSet } from "ai";

import type { ApprovalView } from "@/lib/ai/chat-types";
import {
  MUTATION_TOOL_NAMES,
  OPEN_TRACKER,
  resolveEnabledTools,
  TRACKERS,
  type Tracker,
} from "@/lib/ai/tool-catalog";
import { CHAT_TOOLS, executeTool, TRACKER_TOOLS } from "@/lib/ai/tools";
import { oneOf, tool as define, type ToolResult } from "@/lib/ai/tools/shared";

// Adapts the hand-written JSON Schema tool definitions in lib/ai/tools.ts into
// the shape the AI SDK wants, without duplicating 400 lines of schema as zod.
// Execution still funnels through executeTool, so the assistant hits exactly
// the same validation and ownership checks as the app's own forms.
//
// executeTool reports failure as { isError: true } rather than throwing, which
// the SDK cannot see. The returned runtime records which tool calls failed so
// the route can still mark the right activity chip red.
// Tool results are replayed on every subsequent step, so an unbounded result
// (a large board) is paid for again and again. Matches the cap the route used
// before the AI SDK migration; the model sees the truncated text too.
const MAX_TOOL_RESULT_CHARS = 6_000;

// Groq validates tool arguments against these schemas server-side and rejects
// the whole call with a 400 when they do not match. The model routinely sends
// `null` for optional fields it has nothing to say about:
//
//   parameters for tool create_task did not match schema:
//   `/notes`: expected string, but got null
//
// so every optional property has to accept null explicitly (and null has to be
// added to any enum, or the enum check fails instead). The executor already
// normalises null away — optText is z.string().nullish() with `?? undefined`.
// Done here, at the adapter boundary, so it stays correct as tools are added.
function allowNullForOptionals(schema: JSONSchema7): JSONSchema7 {
  if (schema.type === "array" && schema.items && typeof schema.items === "object") {
    return { ...schema, items: allowNullForOptionals(schema.items as JSONSchema7) };
  }
  if (!schema.properties) return schema;

  const required = new Set(schema.required ?? []);
  const properties: Record<string, JSONSchema7Definition> = {};

  for (const [key, definition] of Object.entries(schema.properties)) {
    if (typeof definition !== "object") {
      properties[key] = definition;
      continue;
    }
    // Recurse first so nested objects and array items are relaxed even when the
    // property holding them is itself required (e.g. create_story_tasks.items).
    let property = allowNullForOptionals(definition);
    if (!required.has(key)) {
      if (typeof property.type === "string" && property.type !== "null") {
        property = { ...property, type: [property.type, "null"] };
      }
      if (Array.isArray(property.enum) && !property.enum.includes(null)) {
        property = { ...property, enum: [...property.enum, null] };
      }
    }
    properties[key] = property;
  }

  return { ...schema, properties };
}

// What actually happened in one tool call, so the route can stream the result
// and its timing to the UI without re-deriving either.
export type ToolCallRecord = {
  name: string;
  input: unknown;
  durationMs: number;
  ok: boolean;
  // Exactly the text the model saw (already capped).
  result: string;
  resultTruncated: boolean;
  approval?: ApprovalView;
};

// Answers a call without running it: a change held back for the user's approval,
// one that could not work, or something a retry had already done. Null lets the
// call through.
export type Gate = (
  name: string,
  input: unknown,
) => Promise<{ content: string; approval?: ApprovalView; isError?: boolean } | null>;

// The trackers of a reply (CHAT-TRACK-01). Sending every tool on every step
// costs about three times the tokens, so only the open trackers' tools are sent
// and the model opens another when it needs one.
export type TrackerAccess = {
  // Those the user lets the assistant into. The others have no tools at all.
  allowed: readonly Tracker[];
  // Those ready from the start.
  open: readonly Tracker[];
  // What the model is told when it opens one, or asks for one not allowed.
  describe: (tracker: Tracker) => Promise<ToolResult>;
  timeZone: string | null;
};

const openTrackerTool = (trackers: readonly Tracker[]) =>
  define(
    OPEN_TRACKER,
    "Get another tracker's tools and ids ready. Call it when the request needs a tracker that is not open yet.",
    { tracker: oneOf(trackers) },
    ["tracker"],
  );

export type ToolRuntime = {
  tools: ToolSet;
  // The tools to send with the next step.
  activeTools: () => string[];
  failed: Set<string>;
  calls: Map<string, ToolCallRecord>;
  didMutate: () => boolean;
  // Resolves once no tool is still running.
  settled: () => Promise<void>;
};

export function createToolRuntime(
  uid: string,
  enabled?: string[],
  // Asked before each action, so none starts after Stop.
  isStopped?: () => Promise<boolean>,
  // The user's local date.
  today?: string,
  gate?: Gate,
  // Left out for clients that know only tasks.
  access?: TrackerAccess,
): ToolRuntime {
  // No list means every tool. An empty one means the user turned them all off.
  // Only what is allowed here exists for the reply, so nothing else can run.
  const allow = enabled ? new Set(resolveEnabledTools(enabled)) : null;
  const failed = new Set<string>();
  const calls = new Map<string, ToolCallRecord>();
  let mutated = false;
  const running = new Set<Promise<unknown>>();

  function track<T>(run: () => Promise<T>): Promise<T> {
    const call = run();
    running.add(call);
    const done = () => running.delete(call);
    call.then(done, done);
    return call;
  }

  const isOn = ({ name }: { name: string }) => !allow || allow.has(name);
  const open = new Set<Tracker>(access?.open.filter((tracker) => access.allowed.includes(tracker)));
  const offered = access
    ? TRACKERS.map((tracker) => ({ tracker, defs: TRACKER_TOOLS[tracker].filter(isOn) })).filter(
        ({ defs }) => defs.length > 0,
      )
    : [{ tracker: "tasks" as const, defs: CHAT_TOOLS.filter(isOn) }];
  const defs = offered.flatMap(({ tracker, defs }) =>
    !access || access.allowed.includes(tracker) ? defs : [],
  );
  // One that is not allowed can still be asked for: the user is then asked.
  const canOpen = access ? offered.map(({ tracker }) => tracker) : [];
  const opener = canOpen.some((tracker) => !open.has(tracker)) ? [openTrackerTool(canOpen)] : [];

  const openTracker = async (input: unknown): Promise<ToolResult> => {
    const wanted = (input as { tracker?: unknown } | null)?.tracker;
    const tracker = canOpen.find((name) => name === wanted);
    if (!access || !tracker) return { content: "There is no such tracker.", isError: true };
    const described = await access.describe(tracker);
    if (!described.isError && access.allowed.includes(tracker)) open.add(tracker);
    return described;
  };

  const entries = [...defs, ...opener].map(
    (def) =>
      [
        def.name,
        tool({
          description: def.description,
          inputSchema: jsonSchema(allowNullForOptionals(def.input_schema)),
          execute: (input, { toolCallId }) => track(async () => {
            // Timed here rather than around the stream parts in the route:
            // smoothStream paces the stream word by word, so a tool-call part
            // queued behind buffered narration is *delivered* late and a
            // route-side timestamp would report that delay as tool time.
            const startedAt = Date.now();
            if (await isStopped?.()) {
              const content = "Not run: the reply was stopped.";
              failed.add(toolCallId);
              calls.set(toolCallId, {
                name: def.name,
                input,
                durationMs: 0,
                ok: false,
                result: content,
                resultTruncated: false,
              });
              return content;
            }
            let result;
            try {
              const held = await gate?.(def.name, input);
              if (held) {
                // Not a change yet, so it does not set `mutated`.
                if (held.isError) failed.add(toolCallId);
                calls.set(toolCallId, {
                  name: def.name,
                  input,
                  durationMs: Date.now() - startedAt,
                  ok: !held.isError,
                  result: held.content,
                  resultTruncated: false,
                  approval: held.approval,
                });
                return held.content;
              }
              result =
                def.name === OPEN_TRACKER
                  ? await openTracker(input)
                  : await executeTool(def.name, input, uid, today, access?.timeZone);
            } catch (cause) {
              // executeTool reports failure as { isError } rather than
              // throwing, but a driver-level failure would otherwise leave no
              // record and strand the row on "running".
              calls.set(toolCallId, {
                name: def.name,
                input,
                durationMs: Date.now() - startedAt,
                ok: false,
                result: cause instanceof Error ? cause.message : String(cause),
                resultTruncated: false,
              });
              throw cause;
            }

            if (result.changed) mutated = true;
            if (result.isError) {
              failed.add(toolCallId);
            } else if (MUTATION_TOOL_NAMES.has(def.name)) {
              mutated = true;
            }
            // The error text goes back to the model as the tool result so it
            // can explain the problem or retry with corrected input.
            const content = result.content.slice(0, MAX_TOOL_RESULT_CHARS);
            calls.set(toolCallId, {
              name: def.name,
              input,
              durationMs: Date.now() - startedAt,
              ok: !result.isError,
              result: content,
              resultTruncated: content.length < result.content.length,
            });
            return content;
          }),
        }),
      ] as const,
  );

  return {
    tools: Object.fromEntries(entries) as ToolSet,
    activeTools: () => [
      ...offered.flatMap(({ tracker, defs }) =>
        !access || open.has(tracker) ? defs.map(({ name }) => name) : [],
      ),
      ...opener.map(({ name }) => name),
    ],
    failed,
    calls,
    didMutate: () => mutated,
    settled: async () => {
      await Promise.allSettled([...running]);
    },
  };
}
