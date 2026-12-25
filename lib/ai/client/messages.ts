// What the web page, the widget and the Android app do with one reply. Pure: no
// browser, Next.js or React Native imports.
import type { SseEvent } from "@/lib/ai/client/sse";
import type { ChatMessageView, ToolSelectionView } from "@/lib/ai/chat-types";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import type { Preferences } from "@/lib/preferences";

// Unique per message, so the server can tell a repeat from a new one.
export const newTurnId = () =>
  `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

// The body of POST /api/chat. `enabledTools` is left out when nothing is off:
// the server reads that as "no filter".
export function chatRequest(
  message: string,
  conversationId: string | null,
  chat: Preferences["chat"],
  turnId?: string,
) {
  const off = new Set(chat.disabledTools);
  return {
    conversationId: conversationId ?? undefined,
    message,
    enabledTools: off.size ? ALL_TOOL_NAMES.filter((name) => !off.has(name)) : undefined,
    autoSelect: chat.autoSelect,
    model: chat.model,
    turnId,
  };
}

// What one stream event does to the reply being written. An event that changes
// nothing returns the same object, so memoized bubbles do not repaint.
export function applyEvent(message: ChatMessageView, { event, data }: SseEvent): ChatMessageView {
  if (event === "text") return { ...message, text: message.text + String(data.delta ?? "") };
  if (event === "selection") {
    return { ...message, selection: data as unknown as ToolSelectionView };
  }
  if (event === "error") {
    return { ...message, status: "failed", error: String(data.message ?? "Something went wrong.") };
  }
  if (event === "done") {
    return data.status === "stopped" ? { ...message, status: "stopped" } : message;
  }
  if (event !== "tool") return message;
  if (data.state === "start") {
    return {
      ...message,
      toolCalls: [
        ...message.toolCalls,
        {
          id: String(data.id),
          name: String(data.name),
          args: (data.args as Record<string, unknown>) ?? {},
          argsTruncated: Boolean(data.argsTruncated),
          result: null,
          resultTruncated: false,
          state: "running",
          durationMs: null,
        },
      ],
    };
  }
  // Matched by call id: two calls of one tool can run in parallel.
  return {
    ...message,
    toolCalls: message.toolCalls.map((call) =>
      call.id === data.id
        ? {
            ...call,
            state: data.ok ? "ok" : "error",
            result: String(data.result ?? ""),
            resultTruncated: Boolean(data.resultTruncated),
            durationMs: (data.durationMs as number | null) ?? null,
          }
        : call,
    ),
  };
}

// Once the stream is over. A reply with nothing in it is removed, and how it
// ended moves to the question, which is where a reloaded chat shows it.
export function settleReply(messages: ChatMessageView[], userId: string, replyId: string) {
  const reply = messages.find((message) => message.id === replyId);
  if (!reply || reply.text || reply.toolCalls.length) return messages;
  const { status, error } = reply;
  return messages.flatMap((message) => {
    if (message.id === replyId) return [];
    if (message.id !== userId || !status) return [message];
    return [{ ...message, status, ...(error ? { error } : {}) }];
  });
}
