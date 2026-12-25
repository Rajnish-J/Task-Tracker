import type { ChatMessageView, ToolSelectionView } from "@/lib/ai/chat-types";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";
import type { Preferences } from "@/lib/preferences";

import type { SseEvent } from "./sse";

// Mirrors MAX_MESSAGE_CHARS in app/api/chat/route.ts.
export const MAX_MESSAGE_CHARS = 20_000;

// The body of POST /api/chat, the same as the web sends. `enabledTools` is left
// out when nothing is off: the server reads that as "no filter".
export function chatRequest(message: string, conversationId: string | null, chat: Preferences["chat"], turnId?: string) {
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

// What one stream event does to the reply being written (as use-chat.ts on the web).
export function applyEvent(message: ChatMessageView, { event, data }: SseEvent): ChatMessageView {
  if (event === "text") return { ...message, text: message.text + String(data.delta ?? "") };
  if (event === "selection") return { ...message, selection: data as unknown as ToolSelectionView };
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
