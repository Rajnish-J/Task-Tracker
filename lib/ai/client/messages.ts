// What the web page, the widget and the Android app do with one reply. Pure: no
// browser, Next.js or React Native imports.
import type { SseEvent } from "@/lib/ai/client/sse";
import type { ApprovalView, ChatMessageView, ToolCallView } from "@/lib/ai/chat-types";
import { modelMetaFor } from "@/lib/ai/model-catalog";
import {
  ALL_TOOL_NAMES,
  CONSENT_TRACKERS,
  MUTATION_TOOL_NAMES,
  OPEN_TRACKER,
  type ConsentTracker,
} from "@/lib/ai/tool-catalog";
import type { Preferences } from "@/lib/preferences";

// Unique per message, so the server can tell a repeat from a new one.
export const newTurnId = () =>
  `turn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

// Undefined where the platform cannot say; the server then uses UTC.
export const localTimeZone = (): string | undefined =>
  Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

// The body of POST /api/chat. `enabledTools` is left out when nothing is off:
// the server reads that as "no filter".
export function chatRequest(
  message: string,
  conversationId: string | null,
  chat: Preferences["chat"],
  turnId?: string,
  // Asks again for the last message, whose reply was cut short.
  retry?: boolean,
) {
  const off = new Set(chat.disabledTools);
  return {
    conversationId: conversationId ?? undefined,
    message,
    enabledTools: off.size ? ALL_TOOL_NAMES.filter((name) => !off.has(name)) : undefined,
    model: chat.model,
    // This client can show a Delete button.
    approvals: true,
    timeZone: localTimeZone(),
    turnId,
    retry,
  };
}

// Text that follows an action is a new paragraph, not the end of the last one.
function appendText(message: ChatMessageView, delta: string): ChatMessageView {
  const parts = message.parts ?? [];
  const last = parts.at(-1);
  if (last?.type === "text") {
    return {
      ...message,
      text: message.text + delta,
      parts: [...parts.slice(0, -1), { type: "text", text: last.text + delta }],
    };
  }
  const piece = delta.trimStart();
  if (!piece) return message;
  return {
    ...message,
    text: message.text ? `${message.text.trimEnd()}\n\n${piece}` : piece,
    parts: [...parts, { type: "text", text: piece }],
  };
}

export type ReplyPiece = { type: "text"; text: string } | { type: "tool"; call: ToolCallView };

// A reply's pieces in order, ready to draw. Without parts: actions, then text.
export function replyPieces({ parts, text, toolCalls }: ChatMessageView): ReplyPiece[] {
  if (!parts) {
    return [
      ...toolCalls.map((call): ReplyPiece => ({ type: "tool", call })),
      ...(text ? [{ type: "text", text } as const] : []),
    ];
  }
  return parts.flatMap((part): ReplyPiece[] => {
    if (part.type === "text") return [part];
    const call = toolCalls.find((entry) => entry.id === part.id);
    return call ? [{ type: "tool", call }] : [];
  });
}

// What one stream event does to the reply being written. An event that changes
// nothing returns the same object, so memoized bubbles do not repaint.
export function applyEvent(message: ChatMessageView, { event, data }: SseEvent): ChatMessageView {
  if (event === "text") return appendText(message, String(data.delta ?? ""));
  if (event === "model") return { ...message, answeredBy: String(data.model) };
  if (event === "allowance") {
    const { remaining, resetsAt } = data as { remaining: number; resetsAt: string };
    return { ...message, allowance: { remaining, resetsAt } };
  }
  if (event === "waiting") {
    return { ...message, waitingUntil: Date.now() + Number(data.seconds ?? 0) * 1000 };
  }
  if (event === "error") {
    const error = String(data.message ?? "Something went wrong.");
    return { ...message, status: "failed", error, waitingUntil: undefined };
  }
  if (event === "done") {
    const ended: ChatMessageView = message.waitingUntil
      ? { ...message, waitingUntil: undefined }
      : message;
    return data.status === "stopped" ? { ...ended, status: "stopped" } : ended;
  }
  if (event !== "tool") return message;
  if (data.state === "start") {
    return {
      ...message,
      parts: [...(message.parts ?? []), { type: "tool", id: String(data.id) }],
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
            ...(data.approval ? { approval: data.approval as ApprovalView } : {}),
          }
        : call,
    ),
  };
}

// Seconds left of a wait for a busy AI; 0 once it is over.
export const secondsLeft = (until: number | undefined, now = Date.now()) =>
  until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0;

export const busyText = (seconds: number) => `The AI is busy, continuing in ${seconds} s`;

export const backupText = (modelId: string) =>
  `Answered by ${modelMetaFor(modelId)?.label ?? modelId}, the backup model`;

export function allowanceText({ remaining, resetsAt }: { remaining: number; resetsAt: string }) {
  const at = new Date(resetsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const left = remaining === 0 ? "No messages" : `${remaining} message${remaining === 1 ? "" : "s"}`;
  return `${left} left today · resets at ${at}`;
}

export const CONNECTION_LOST = "Connection lost";

// The stream broke off. Nothing is known about actions still under way, so none
// is left looking as if it is running.
export function markInterrupted(message: ChatMessageView): ChatMessageView {
  if (!message.toolCalls.some((call) => call.state === "running")) return message;
  return {
    ...message,
    toolCalls: message.toolCalls.map((call) =>
      call.state === "running"
        ? { ...call, state: "error", result: "Connection lost before this finished." }
        : call,
    ),
  };
}

// Whether a reply changed the workspace, however it ended: the boards behind the
// chat are then read again.
export const countChanges = (message: ChatMessageView | undefined) =>
  message?.toolCalls.filter(
    (call) =>
      call.state === "ok" &&
      MUTATION_TOOL_NAMES.has(call.name) &&
      // A held change has changed nothing until it is approved.
      (!call.approval || call.approval.status === "approved"),
  ).length ?? 0;

// Still waiting for an answer, and in time to give one.
export const isOpen = (approval: ApprovalView, now = Date.now()) =>
  approval.status === "pending" && !(Date.parse(approval.expiresAt) <= now);

// The verbs of the changes that wait for the user, once they are done.
export const PAST_TENSE: Record<string, string> = {
  Add: "Added",
  Update: "Updated",
  Move: "Moved",
  Set: "Set",
  Post: "Posted",
  Skip: "Skipped",
  Pause: "Paused",
  Resume: "Resumed",
  Match: "Matched",
  Delete: "Deleted",
};

// The tracker this action asked for and the user has not allowed yet.
export function trackerAsked({
  name,
  result,
}: Pick<ToolCallView, "name" | "result">): ConsentTracker | undefined {
  if (name !== OPEN_TRACKER || !result?.startsWith("{")) return undefined;
  try {
    const { notAllowed } = JSON.parse(result) as { notAllowed?: string };
    return CONSENT_TRACKERS.find((tracker) => tracker === notAllowed);
  } catch {
    return undefined;
  }
}

export function approvalOutcome(approval: ApprovalView) {
  if (approval.action) {
    if (approval.status === "approved") return PAST_TENSE[approval.action] ?? "Done";
    if (approval.status === "cancelled") return "Cancelled — nothing was changed";
    if (approval.status === "failed") return "Could not be done";
    return "Expired — ask again";
  }
  if (approval.status === "approved") return "Deleted";
  if (approval.status === "cancelled") return "Cancelled — nothing was deleted";
  if (approval.status === "failed") return "Could not be deleted";
  return "Expired — ask again to delete it";
}

// Puts an approval's new state on whichever reply asked for it.
export function applyApproval(messages: ChatMessageView[], approval: ApprovalView) {
  return messages.map((message) =>
    message.toolCalls.some((call) => call.approval?.id === approval.id)
      ? {
          ...message,
          toolCalls: message.toolCalls.map((call) =>
            call.approval?.id === approval.id ? { ...call, approval } : call,
          ),
        }
      : message,
  );
}

export const wasCutShort = ({ status, error }: ChatMessageView) =>
  status === "stopped" || status === "failed" || Boolean(error);

// Said beside Retry: what will not run again. Empty when nothing had run.
export function alreadyDoneText(message: ChatMessageView) {
  const done = countChanges(message);
  if (!done) return "";
  return `${done === 1 ? "1 action is" : `${done} actions are`} already done and will not be repeated.`;
}

export const changedData = (message: ChatMessageView | undefined) => countChanges(message) > 0;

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
