import { toast } from "sonner";

import type { ChatMessageView } from "@/components/chat/types";
import type { ApprovalView } from "@/lib/ai/chat-types";
import {
  applyEvent,
  changedData,
  applyApproval,
  countChanges,
  localTimeZone,
  CONNECTION_LOST,
  markInterrupted,
  newTurnId,
  settleReply,
} from "@/lib/ai/client/messages";
import { createSseParser, type SseEvent } from "@/lib/ai/client/sse";
import { MAX_MESSAGE_CHARS } from "@/lib/ai/limits";
import type { Tracker } from "@/lib/ai/tool-catalog";

// The chats this browser tab has open, outside any one screen (CHAT-CLIENT-03),
// so a reply keeps arriving while the user is on another page or another chat.

// What the composer's settings contribute to one request.
export type SendOptions = {
  // Asks again for the last message, whose reply was cut short.
  retry?: boolean;
  enabledTools?: string[];
  model?: string;
  // The tracker on screen, whose tools the assistant has ready.
  page?: Tracker;
  // The chat named by the address, which wins over the loaded one.
  conversationId?: string;
};

export type ChatState = {
  // Null until a new chat is accepted, and until a saved one has loaded.
  conversationId: string | null;
  messages: ChatMessageView[];
  isStreaming: boolean;
  isLoading: boolean;
  error: string | null;
  // Why the chat that was asked for is not on screen.
  loadError: "not-found" | "failed" | null;
  // The connection dropped part way through a message, which can be retried.
  canRetry: boolean;
  // The composer's text. It lives here because the composer is remounted when
  // the start screen gives way to the conversation, and a failed send must still
  // have it.
  draft: string;
};

const EMPTY: ChatState = {
  conversationId: null,
  messages: [],
  isStreaming: false,
  isLoading: false,
  error: null,
  loadError: null,
  canRetry: false,
  draft: "",
};

// How often a reply running without this tab is read again.
const WATCH_EVERY_MS = 2_000;

let clientMessageId = 0;
const nextId = () => `local-${++clientMessageId}`;

// Stops a reply on the server; leaving alone would not.
const requestStop = (turnId: string) =>
  fetch(`/api/chat/turns/${turnId}/stop`, { method: "POST" })
    .then((response) => response.ok)
    .catch(() => false);

// This client can draw every kind of card, not only deletes.
const savedChatUrl = (id: string) => `/api/chat/conversations/${id}?cards=all`;

type SavedChat = { messages: ChatMessageView[]; activeTurnId?: string | null };

// Room for the reply that is still on its way.
const withPlaceholder = ({ messages, activeTurnId }: SavedChat): ChatMessageView[] =>
  activeTurnId && messages.at(-1)?.role === "user"
    ? [...messages, { id: `pending-${activeTurnId}`, role: "assistant", text: "", toolCalls: [] }]
    : messages;

function listeners() {
  const all = new Set<() => void>();
  return {
    subscribe(listener: () => void) {
      all.add(listener);
      return () => void all.delete(listener);
    },
    emit: () => all.forEach((listener) => listener()),
  };
}

export class ChatSession {
  private state: ChatState = EMPTY;
  private changes = listeners();
  private abort: AbortController | null = null;
  // The reply being written. known: the server has its turn, so it can be asked
  // to stop. Stop pressed before then is passed on as soon as it is.
  // shown: how many of its changes the pages behind the chat were refreshed for.
  private turn: { id: string; known: boolean; stopping: boolean; shown: number } | null = null;
  private loads = 0;
  private disposed = false;
  // Retry on a stopped or failed reply. The server repeats nothing it finished.
  again = (options: SendOptions = {}) => {
    const last = this.state.messages.findLast((message) => message.role === "user");
    if (last) void this.send(last.text, { ...options, retry: true });
  };

  // The message whose stream broke off, or that may not have arrived at all.
  private lost: { turnId: string; text: string; options: SendOptions } | null = null;

  constructor(private store: ChatStore) {}

  subscribe = (listener: () => void) => this.changes.subscribe(listener);
  get = () => this.state;

  private set(patch: Partial<ChatState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    this.changes.emit();
  }

  private setMessages(update: (current: ChatMessageView[]) => ChatMessageView[]) {
    this.set({ messages: update(this.state.messages) });
  }

  setDraft = (draft: string) => this.set({ draft });

  send = async (text: string, options: SendOptions = {}, retryId?: string) => {
    const trimmed = text.trim();
    if (!trimmed || this.state.isStreaming || this.state.isLoading) return;

    // Text that did not get through goes back into an empty box.
    const keepText = () => this.set({ draft: this.state.draft || trimmed });

    // Caught here so a long paste fails instantly with a useful message
    // instead of a round trip.
    if (trimmed.length > MAX_MESSAGE_CHARS) {
      const message = `That message is too long (${trimmed.length.toLocaleString()} characters) — trim it to ${MAX_MESSAGE_CHARS.toLocaleString()}, or split it across two messages.`;
      this.set({ error: message });
      toast.error(message);
      keepText();
      return;
    }

    const targetId = options.conversationId ?? this.state.conversationId;
    const userId = nextId();
    const replyId = nextId();
    // accepted: the server has the message. replied: something came back.
    // saved: the reply is stored.
    let accepted = false;
    let replied = false;
    let failed = false;
    let saved = false;
    // ended: the server said it was done. repeat: it already had this message.
    let ended = false;
    let repeat = false;
    let mutated = false;

    // The same text again after a failure to reach the server is the same
    // message, so it keeps its id and cannot run twice.
    const reused = retryId ?? (this.lost?.text === trimmed ? this.lost.turnId : undefined);
    this.lost = null;
    const turn = { id: reused ?? newTurnId(), known: false, stopping: false, shown: 0 };
    this.turn = turn;
    const controller = new AbortController();
    this.abort = controller;
    this.loads += 1;

    this.set({
      error: null,
      canRetry: false,
      isStreaming: true,
      messages: [
        ...this.state.messages,
        { id: userId, role: "user", text: trimmed, toolCalls: [] },
        { id: replyId, role: "assistant", text: "", toolCalls: [] },
      ],
    });

    const handle = (event: SseEvent) => {
      const { data } = event;
      switch (event.event) {
        // A typed "yes" or "no" answered a card further up.
        case "approval":
          this.setMessages((current) => applyApproval(current, data as unknown as ApprovalView));
          return;
        case "meta": {
          turn.known = true;
          if (turn.stopping) void requestStop(turn.id);
          const id = data.conversationId as string;
          if (!targetId && id) {
            this.set({ conversationId: id });
            this.store.created(id, this);
          }
          return;
        }
        case "text":
        case "tool":
          replied = true;
          break;
        case "error": {
          const message = (data.message as string) ?? "Something went wrong.";
          failed = true;
          this.set({ error: message });
          toast.error(message);
          break;
        }
        case "done":
          ended = true;
          repeat = Boolean(data.duplicate);
          saved = Boolean(data.saved);
          mutated = Boolean(data.mutated);
          break;
      }
      this.setMessages((current) =>
        current.map((message) => (message.id === replyId ? applyEvent(message, event) : message)),
      );
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: targetId ?? undefined,
          message: trimmed,
          enabledTools: options.enabledTools,
          model: options.model,
          timeZone: localTimeZone(),
          approvals: true,
          trackers: true,
          page: options.page,
          retry: options.retry,
          turnId: turn.id,
        }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? `Request failed (${response.status})`);
      }

      // Only now is the box cleared, and only if nothing else was typed.
      accepted = true;
      if (this.state.draft.trim() === trimmed) this.set({ draft: "" });

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const parse = createSseParser();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parse(decoder.decode(value, { stream: true })).forEach(handle);
      }
    } catch (cause) {
      // fetch throws a TypeError when the server could not be reached.
      if (cause instanceof TypeError) {
        this.lost = { turnId: turn.id, text: trimmed, options };
      }
      if (!controller.signal.aborted && !accepted) {
        const message = cause instanceof Error ? cause.message : "Something went wrong.";
        this.set({ error: message });
        toast.error(message);
      }
    } finally {
      // However the reply ended. Server actions already revalidated; this
      // re-renders the boards and sidebar behind the chat.
      const changes = countChanges(this.state.messages.find((message) => message.id === replyId));
      this.showChanges(turn, changes || (mutated ? 1 : 0));
      // A stream that ends without saying it is done was cut off.
      if (accepted && !ended && !controller.signal.aborted) {
        this.lost = { turnId: turn.id, text: trimmed, options };
        this.set({ error: CONNECTION_LOST, canRetry: true, isStreaming: false });
        this.setMessages((current) =>
          current.map((message) => (message.id === replyId ? markInterrupted(message) : message)),
        );
        return;
      }
      if (!accepted || (failed && !replied)) keepText();
      const answered = this.state.messages.some(
        (message) => message.id === replyId && (message.text || message.toolCalls.length > 0),
      );
      this.set({ isStreaming: false });
      this.setMessages((current) =>
        settleReply(current, userId, replyId)
          // A message the server never accepted is only in the box.
          .filter((message) => accepted || message.id !== userId)
          .map((message) =>
            // What was stopped or failed part way still counts as a reply.
            message.id === userId && !saved && !answered
              ? { ...message, unanswered: true }
              : message,
          ),
      );
      // The server already had this message: show what it saved.
      const chatId = this.state.conversationId ?? targetId;
      if (repeat && chatId) await this.load(chatId);
    }
  };

  // Shows what the server saved, then sends the message again under the same id
  // if it never arrived.
  retry = async () => {
    const lost = this.lost;
    if (!lost || this.state.isStreaming) return;
    const chatId = this.state.conversationId ?? lost.options.conversationId;
    if (chatId) {
      await this.load(chatId);
      if (this.state.loadError) {
        this.set({ error: CONNECTION_LOST, canRetry: true });
        return;
      }
      if (this.state.messages.some((message) => message.turnId === lost.turnId)) {
        this.lost = null;
        // What ran while the connection was down. A reply still running is
        // refreshed when it ends.
        if (!this.state.isStreaming && changedData(this.state.messages.at(-1))) {
          this.store.refresh();
        }
        return;
      }
    }
    await this.send(lost.text, lost.options, lost.turnId);
  };

  // Reads the saved chat. A chat with a reply arriving here is already current.
  load = async (id: string) => {
    if (this.state.isStreaming) return;
    const load = ++this.loads;
    this.set({
      isLoading: this.state.messages.length === 0,
      error: null,
      loadError: null,
      canRetry: false,
    });
    try {
      const response = await fetch(savedChatUrl(id));
      if (load !== this.loads) return;
      if (response.status === 404) {
        this.store.forget(id);
        this.set({ loadError: "not-found", messages: [], conversationId: null, isLoading: false });
        return;
      }
      if (!response.ok) throw new Error();
      const payload = (await response.json()) as SavedChat;
      if (load !== this.loads) return;
      this.set({ conversationId: id, messages: withPlaceholder(payload), isLoading: false });
      if (payload.activeTurnId) void this.watch(id, payload.activeTurnId);
    } catch {
      if (load !== this.loads) return;
      // The widget has no screen of its own for this, so it shows the line.
      this.set({ loadError: "failed", error: "Could not load this conversation.", isLoading: false });
    }
  };

  // A reply this tab is not streaming (the page was closed, or another tab sent
  // it): show each step as it is saved, until it ends.
  private async watch(chatId: string, turnId: string) {
    const turn = { id: turnId, known: true, stopping: false, shown: 0 };
    this.turn = turn;
    this.set({ isStreaming: true });
    while (this.turn === turn && !this.disposed) {
      await new Promise((resolve) => setTimeout(resolve, WATCH_EVERY_MS));
      const payload: SavedChat | null = await fetch(savedChatUrl(chatId))
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null);
      if (this.turn !== turn || this.disposed) return;
      if (!payload) continue;
      this.set({ messages: withPlaceholder(payload) });
      if (payload.activeTurnId !== turnId) break;
    }
    this.set({ isStreaming: false });
    this.showChanges(turn, countChanges(this.state.messages.at(-1)));
  }

  // Asks the server to stop. The stream stays open until it has, so the screen
  // shows exactly what was saved.
  stop = () => {
    const turn = this.turn;
    if (!turn) return;
    turn.stopping = true;
    // What has already worked is shown now, not after the server has wound the
    // reply up. An action still running is picked up when it ends.
    this.showChanges(turn, countChanges(this.state.messages.at(-1)));
    if (!turn.known) return;
    void requestStop(turn.id).then((asked) => {
      if (!asked) toast.error("Could not stop the reply. Check your connection and try again.");
    });
  };

  // Refreshes only for changes not yet shown, so most replies refresh once.
  private showChanges(turn: { shown: number }, changes: number) {
    if (changes <= turn.shown) return;
    turn.shown = changes;
    this.store.refresh();
  }

  // The buttons of a change that waits for the user.
  decide = async (approval: ApprovalView, decision: "approve" | "cancel") => {
    const chatId = this.state.conversationId;
    const response = await fetch(`/api/chat/approvals/${approval.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision }),
    }).catch(() => null);
    const payload = await response?.json().catch(() => null);

    if (response?.ok && payload) {
      this.setMessages((current) => [
        ...applyApproval(current, payload.approval),
        { id: payload.message.id, role: "assistant", text: payload.message.text, toolCalls: [] },
      ]);
      if (payload.changed) this.store.refresh();
      return;
    }

    toast.error(payload?.error ?? "Could not reach the server. Nothing was changed.");
    // Answered in another tab, or expired: show what the server has.
    if (response?.status !== 409 || !chatId || this.state.isStreaming) return;
    const saved: SavedChat | null = await fetch(savedChatUrl(chatId))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    if (saved && !this.state.isStreaming) this.set({ messages: withPlaceholder(saved) });
  };

  // Stops reading, on sign-out. The server finishes the reply regardless.
  dispose() {
    this.disposed = true;
    this.turn = null;
    this.abort?.abort();
  }
}

export class ChatStore {
  private chats = new Map<string, ChatSession>();
  private changes = listeners();
  // The new chat not yet accepted by the server.
  blank = new ChatSession(this);
  // The chat the floating widget shows: the one last opened anywhere.
  active = this.blank;
  // Raised when a chat is created, so conversation lists load again.
  listVersion = 0;
  private refresher = () => {};

  // How to re-render the server-rendered pages behind the chat.
  setRefresh(refresher: () => void) {
    this.refresher = refresher;
  }

  refresh = () => this.refresher();

  subscribe = (listener: () => void) => this.changes.subscribe(listener);

  // A new chat on its way from the widget to the /chat page. The link pressed
  // names no address if the chat had none yet, and by the time the page arrives
  // the chat may have its id and no longer be the blank one.
  handedOver: ChatSession | null = null;

  handOver(chat: ChatSession | null) {
    this.handedOver = chat;
  }

  // The chat with this id, kept from before or empty and waiting to be loaded.
  open(id: string) {
    let chat = this.chats.get(id);
    if (!chat) {
      chat = new ChatSession(this);
      this.chats.set(id, chat);
    }
    return chat;
  }

  show(chat: ChatSession) {
    if (this.active === chat) return;
    this.active = chat;
    this.changes.emit();
  }

  // A blank chat. One still waiting for its id is left to carry on.
  startNew() {
    if (this.blank.get().messages.length > 0) this.blank = new ChatSession(this);
    this.show(this.blank);
    return this.blank;
  }

  created(id: string, chat: ChatSession) {
    this.chats.set(id, chat);
    if (this.blank === chat) this.blank = new ChatSession(this);
    this.listVersion += 1;
    this.changes.emit();
    this.refresh();
  }

  forget(id: string) {
    this.chats.delete(id);
  }

  clear() {
    for (const chat of new Set([...this.chats.values(), this.blank, this.active])) chat.dispose();
    this.chats.clear();
    this.blank = new ChatSession(this);
    this.active = this.blank;
    this.changes.emit();
  }
}
