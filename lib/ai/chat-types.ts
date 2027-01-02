// Shared view-model types for the chat UI (web page, floating widget and the Android app).

// A change waiting for, or answered by, the user.
export type ApprovalView = {
  id: string;
  // Starts with the verb: "Delete project “Site”", "Add 2 transactions".
  title: string;
  // What goes with it, for example "3 columns, 12 tasks". One line for each
  // thing that changes.
  detail: string;
  // The verb on the button when it is not a delete: "Add", "Update", "Move".
  action?: string;
  status: "pending" | "approved" | "cancelled" | "expired" | "failed";
  expiresAt: string;
};

export type ToolCallView = {
  // Set when this call did not delete anything itself: the user is asked first.
  approval?: ApprovalView;
  // The provider's tool call id. Unique per call, so two parallel calls of the
  // same tool resolve independently — matching by name did not.
  id: string;
  name: string;
  args: Record<string, unknown>;
  argsTruncated: boolean;
  // null while running, and for a replayed call whose result was never stored.
  result: string | null;
  resultTruncated: boolean;
  state: "running" | "ok" | "error";
  durationMs: number | null;
};

// One piece of a reply, in the order it happened. A tool part names an entry of
// toolCalls by id.
export type ReplyPart = { type: "text"; text: string } | { type: "tool"; id: string };

export type ChatMessageView = {
  id: string;
  role: "user" | "assistant";
  text: string;
  toolCalls: ToolCallView[];
  // Absent on user messages and on chats cached by an older version. `text` and
  // `toolCalls` hold the same content, for installed apps that know no parts.
  parts?: ReplyPart[];
  // On a saved user message, the id its client sent it under.
  turnId?: string;
  // A user message that never got a reply.
  unanswered?: boolean;
  // How a reply ended, when it did not simply finish. On the user's message if
  // nothing came back.
  status?: "running" | "stopped" | "failed";
  error?: string;
  // The backup model's id, when it took over this reply.
  answeredBy?: string;
  // Set on a reply when the day's allowance is running low.
  allowance?: { remaining: number; resetsAt: string };
  // While the reply waits for a busy AI: when it tries again.
  waitingUntil?: number;
};

export type ConversationSummary = {
  id: string;
  title: string;
  updatedAt: string;
};
