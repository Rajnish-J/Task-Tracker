import type { ModelMessage } from "ai";

// ChatMessage.content is jsonb. It now holds AI SDK message content, but rows
// written before the Groq/AI-SDK migration hold Anthropic content blocks
// (tool_use / tool_result). Everything that reads history goes through here so
// old conversations still replay and still render.
//
// Anthropic and the AI SDK agree on `{ type: "text", text }`, so text-only rows
// need no conversion. The tool blocks differ in shape, in field names, and in
// which role carries them: Anthropic put tool results in a `user` message, the
// AI SDK needs a dedicated `tool` message.

export type StoredRow = { role: string; content: unknown };

type AnyBlock = Record<string, unknown>;

type Part =
  | { type: "text"; text: string }
  | { type: "tool-call"; toolCallId: string; toolName: string; input: unknown }
  | {
      type: "tool-result";
      toolCallId: string;
      toolName: string;
      output: { type: "text"; value: string };
    };

function asString(value: unknown) {
  return typeof value === "string" ? value : JSON.stringify(value ?? "");
}

// An AI SDK tool-result `output` is { type: "text" | "json" | "error-text" |
// "error-json" | "content", value }. This app's executor returns a plain
// string, so it is always "text" in practice; the rest is defensive.
function outputText(output: unknown): string {
  if (typeof output === "string") return output;
  if (output && typeof output === "object" && "value" in output) {
    return asString((output as { value: unknown }).value);
  }
  return asString(output);
}

function isErrorOutput(output: unknown): boolean {
  if (!output || typeof output !== "object" || !("type" in output)) return false;
  return String((output as { type: unknown }).type).startsWith("error");
}

// Legacy tool_result blocks carry only tool_use_id, never the tool name, so the
// name is recovered from the tool_use block earlier in the same conversation.
function toParts(blocks: AnyBlock[], toolNames: Map<string, string>): Part[] {
  const parts: Part[] = [];

  for (const block of blocks) {
    switch (block?.type) {
      case "text": {
        const text = block.text;
        if (typeof text === "string" && text.trim()) parts.push({ type: "text", text });
        break;
      }
      case "tool_use": {
        const id = String(block.id ?? "");
        const name = String(block.name ?? "");
        toolNames.set(id, name);
        parts.push({ type: "tool-call", toolCallId: id, toolName: name, input: block.input ?? {} });
        break;
      }
      case "tool-call": {
        const id = String(block.toolCallId ?? "");
        const name = String(block.toolName ?? "");
        toolNames.set(id, name);
        // Rebuilt from known fields rather than passed through: stored blocks
        // carry UI-only extras (see _durationMs below) that must not be
        // replayed to the provider.
        parts.push({ type: "tool-call", toolCallId: id, toolName: name, input: block.input ?? {} });
        break;
      }
      case "tool_result": {
        const id = String(block.tool_use_id ?? "");
        parts.push({
          type: "tool-result",
          toolCallId: id,
          toolName: toolNames.get(id) ?? "unknown_tool",
          output: { type: "text", value: asString(block.content) },
        });
        break;
      }
      case "tool-result": {
        const id = String(block.toolCallId ?? "");
        parts.push({
          type: "tool-result",
          toolCallId: id,
          toolName: String(block.toolName ?? toolNames.get(id) ?? "unknown_tool"),
          output: { type: "text", value: outputText(block.output) },
        });
        break;
      }
      default:
        // Reasoning, images and anything provider-specific are dropped: they
        // are not needed to replay the conversation and may not survive a
        // round trip through another provider.
        break;
    }
  }

  return parts;
}

function toMessage(row: StoredRow, toolNames: Map<string, string>): ModelMessage | null {
  if (typeof row.content === "string") {
    const text = row.content.trim();
    if (!text) return null;
    return { role: row.role === "assistant" ? "assistant" : "user", content: text };
  }
  if (!Array.isArray(row.content)) return null;

  const parts = toParts(row.content as AnyBlock[], toolNames);
  if (parts.length === 0) return null;

  // A message made only of tool results is a `tool` message, whatever role the
  // row was stored under.
  if (parts.every((part) => part.type === "tool-result")) {
    return { role: "tool", content: parts } as ModelMessage;
  }

  if (row.role === "assistant") {
    return { role: "assistant", content: parts } as ModelMessage;
  }

  // User messages carry text only — a stray tool part here would be rejected.
  const textParts = parts.filter((part) => part.type === "text");
  if (textParts.length === 0) return null;
  return { role: "user", content: textParts } as ModelMessage;
}

export function normalizeStoredMessages(rows: StoredRow[]): ModelMessage[] {
  const toolNames = new Map<string, string>();
  const messages: ModelMessage[] = [];
  for (const row of rows) {
    const message = toMessage(row, toolNames);
    if (message) messages.push(message);
  }
  return messages;
}

// A user message directly followed by another was never answered: the reply was
// stopped or failed. Sent again with the next request, the model would carry out
// the old instruction too, so it is left out.
export function dropUnanswered(messages: ModelMessage[]): ModelMessage[] {
  return messages.filter(
    (message, index) => !(message.role === "user" && messages[index + 1]?.role === "user"),
  );
}

export function messageText(message: ModelMessage): string {
  if (typeof message.content === "string") return message.content.trim();
  if (!Array.isArray(message.content)) return "";
  return message.content
    .filter((part): part is { type: "text"; text: string } => part.type === "text")
    .map((part) => part.text)
    .join("\n")
    .trim();
}

export function messageToolCalls(message: ModelMessage): { name: string }[] {
  if (!Array.isArray(message.content)) return [];
  const calls: { name: string }[] = [];
  for (const part of message.content) {
    if (part.type === "tool-call") calls.push({ name: part.toolName });
  }
  return calls;
}

export function hasText(message: ModelMessage): boolean {
  return messageText(message).length > 0;
}

export function hasToolCall(message: ModelMessage): boolean {
  return messageToolCalls(message).length > 0;
}

// Tool calls and results read straight off a stored jsonb content array,
// without building a whole ModelMessage. Used by the replay route to rebuild
// the tool rows, and tolerant of both the legacy (tool_use / tool_result) and
// current (tool-call / tool-result) block shapes.

export type StoredToolCall = { id: string; name: string; args: Record<string, unknown> };
export type StoredToolResult = {
  id: string;
  text: string;
  isError: boolean;
  durationMs: number | null;
  // The approval the call is waiting on, or was.
  approvalId?: string;
};

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function storedToolCalls(content: unknown): StoredToolCall[] {
  if (!Array.isArray(content)) return [];
  const calls: StoredToolCall[] = [];
  for (const block of content as AnyBlock[]) {
    if (block?.type === "tool_use") {
      calls.push({
        id: String(block.id ?? ""),
        name: String(block.name ?? ""),
        args: asRecord(block.input),
      });
    } else if (block?.type === "tool-call") {
      calls.push({
        id: String(block.toolCallId ?? ""),
        name: String(block.toolName ?? ""),
        args: asRecord(block.input),
      });
    }
  }
  return calls.filter((call) => call.name.length > 0);
}

export function storedToolResults(content: unknown): StoredToolResult[] {
  if (!Array.isArray(content)) return [];
  const results: StoredToolResult[] = [];
  for (const block of content as AnyBlock[]) {
    if (block?.type === "tool_result") {
      // Legacy Anthropic shape: content is a string or a block array, and the
      // tool name lives only on the matching tool_use block.
      results.push({
        id: String(block.tool_use_id ?? ""),
        text: asString(block.content),
        isError: block.is_error === true,
        durationMs: null,
      });
    } else if (block?.type === "tool-result") {
      results.push({
        id: String(block.toolCallId ?? ""),
        text: outputText(block.output),
        // The executor reports failure as ordinary text, so the chat route
        // records it as _ok. Rows without the flag are read from the output.
        isError: block._ok === false || isErrorOutput(block.output),
        // Written by the chat route for the UI only; absent on older rows.
        durationMs: typeof block._durationMs === "number" ? block._durationMs : null,
        ...(typeof block._approval === "string" ? { approvalId: block._approval } : {}),
      });
    }
  }
  return results;
}

export function storedToolNames(content: unknown): string[] {
  return storedToolCalls(content).map((call) => call.name);
}

// Replayed history must say which requests were cut short. Without this the
// model sees an unfinished request and carries it out with the next one.
export const UNFINISHED_NOTE_MARK = "Do not continue or retry that request";

const unfinishedNote = (status: "stopped" | "failed") =>
  `[The reply to the message above ${status === "stopped" ? "was stopped by the user" : "failed"}. ${UNFINISHED_NOTE_MARK} unless the user asks for it.]`;

// Adds the note after the last row of each stopped or failed turn.
export function noteUnfinished(
  rows: (StoredRow & { turnId?: string | null })[],
  unfinished: ReadonlyMap<string, "stopped" | "failed">,
): StoredRow[] {
  return rows.flatMap((row, index) => {
    const status = row.turnId ? unfinished.get(row.turnId) : undefined;
    if (!status || rows[index + 1]?.turnId === row.turnId) return [row];
    return [row, { role: "assistant", content: [{ type: "text", text: unfinishedNote(status) }] }];
  });
}

// A stored reply's text and tool calls in the order the model produced them.
export function storedParts(
  content: unknown,
  text: string,
): ({ type: "text"; text: string } | { type: "tool"; id: string })[] {
  const parts: ({ type: "text"; text: string } | { type: "tool"; id: string })[] = [];
  let hasStoredText = false;
  for (const block of Array.isArray(content) ? (content as AnyBlock[]) : []) {
    if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) {
      parts.push({ type: "text", text: block.text.trim() });
      hasStoredText = true;
    } else {
      const [call] = storedToolCalls([block]);
      if (call) parts.push({ type: "tool", id: call.id });
    }
  }
  // Rows whose content carries no text of its own, such as a plain string.
  if (!hasStoredText && text) parts.unshift({ type: "text", text });
  return parts;
}
