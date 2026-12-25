"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import type { ChatMessageView, ToolCallView, ToolSelectionView } from "@/components/chat/types";
import { MAX_MESSAGE_CHARS } from "@/lib/ai/limits";

// What the composer's settings contribute to one request.
export type SendOptions = {
  enabledTools?: string[];
  autoSelect?: boolean;
  model?: string;
  // The chat named by the address, which wins over the loaded one.
  conversationId?: string;
};

type UseChatOptions = {
  // Fired when the server assigns an id to a brand-new conversation (so the
  // conversation list can refresh/select it).
  onConversationCreated?: (conversationId: string) => void;
};

// How often a reply running without this page is read again.
const WATCH_EVERY_MS = 2_000;

// Stops a reply on the server; leaving alone would not.
const requestStop = (turnId: string) =>
  fetch(`/api/chat/turns/${turnId}/stop`, { method: "POST" }).then((response) => response.ok);

type SavedChat = { messages: ChatMessageView[]; activeTurnId?: string | null };

// Room for the reply that is still on its way.
const withPlaceholder = ({ messages, activeTurnId }: SavedChat): ChatMessageView[] =>
  activeTurnId && messages.at(-1)?.role === "user"
    ? [...messages, { id: `pending-${activeTurnId}`, role: "assistant", text: "", toolCalls: [] }]
    : messages;

// Abort reason for switching or clearing the chat, as opposed to pressing Stop.
const LEFT_CHAT = "left-chat";

let clientMessageId = 0;
const nextId = () => `local-${++clientMessageId}`;

// Client state machine for one chat surface. Streams POST /api/chat (SSE over
// fetch), appends text deltas and tool chips to the in-flight assistant
// message, and refreshes server-rendered data when the assistant mutated the
// workspace.
export function useChat(options: UseChatOptions = {}) {
  const router = useRouter();
  const [messages, setMessages] = React.useState<ChatMessageView[]>([]);
  const [conversationId, setConversationId] = React.useState<string | null>(null);
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Why the chat that was asked for is not on screen.
  const [loadError, setLoadError] = React.useState<"not-found" | "failed" | null>(null);
  // The composer's text. It lives here because the composer is remounted when
  // the start screen gives way to the conversation, and a failed send must still
  // have it.
  const [draft, setDraft] = React.useState("");
  const chatIdRef = React.useRef(conversationId);
  React.useEffect(() => {
    chatIdRef.current = conversationId;
  });
  const abortRef = React.useRef<AbortController | null>(null);
  // The reply being written. known: the server has its turn, so it can be asked
  // to stop. Stop pressed before then is passed on as soon as it is.
  const turnRef = React.useRef<{ id: string; known: boolean; stopping: boolean } | null>(null);
  const onCreatedRef = React.useRef(options.onConversationCreated);
  onCreatedRef.current = options.onConversationCreated;

  React.useEffect(() => () => abortRef.current?.abort(), []);

  const updateAssistant = React.useCallback(
    (id: string, updater: (message: ChatMessageView) => ChatMessageView) => {
      setMessages((current) =>
        current.map((message) => (message.id === id ? updater(message) : message)),
      );
    },
    [],
  );

  const send = React.useCallback(
    async (text: string, options: SendOptions = {}) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;

      // Text that did not get through goes back into an empty box.
      const keepText = () => setDraft((current) => current || trimmed);

      // Caught here so a long paste fails instantly with a useful message
      // instead of a round trip.
      if (trimmed.length > MAX_MESSAGE_CHARS) {
        const message = `That message is too long (${trimmed.length.toLocaleString()} characters) — trim it to ${MAX_MESSAGE_CHARS.toLocaleString()}, or split it across two messages.`;
        setError(message);
        toast.error(message);
        keepText();
        return;
      }

      const targetId = options.conversationId ?? conversationId;
      loadRef.current = targetId;
      setError(null);
      const userId = nextId();
      const assistantId = nextId();
      // accepted: the server has the message. replied: something came back.
      // saved: the reply is stored.
      let accepted = false;
      let replied = false;
      let failed = false;
      let saved = false;
      setMessages((current) => [
        ...current,
        { id: userId, role: "user", text: trimmed, toolCalls: [] },
        { id: assistantId, role: "assistant", text: "", toolCalls: [] },
      ]);
      setIsStreaming(true);

      const turn = { id: crypto.randomUUID(), known: false, stopping: false };
      turnRef.current = turn;
      let stopped = false;

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversationId: targetId ?? undefined,
            message: trimmed,
            enabledTools: options.enabledTools,
            autoSelect: options.autoSelect ?? false,
            model: options.model,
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
        setDraft((current) => (current.trim() === trimmed ? "" : current));

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleEvent = (event: string, data: Record<string, unknown>) => {
          switch (event) {
            case "meta": {
              turn.known = true;
              if (turn.stopping) void requestStop(turn.id);
              const id = data.conversationId as string;
              if (!targetId && id) {
                setConversationId(id);
                if (onCreatedRef.current) {
                  onCreatedRef.current(id);
                } else {
                  // No owner callback (the floating widget) — still refresh so
                  // the new chat appears in the server-rendered sidebar.
                  router.refresh();
                }
              }
              break;
            }
            case "text":
              replied = true;
              updateAssistant(assistantId, (message) => ({
                ...message,
                text: message.text + ((data.delta as string) ?? ""),
              }));
              break;
            case "selection":
              updateAssistant(assistantId, (message) => ({
                ...message,
                selection: {
                  selected: (data.selected as ToolSelectionView["selected"]) ?? [],
                  total: (data.total as number) ?? 0,
                  reason: (data.reason as string) ?? "",
                },
              }));
              break;
            case "tool":
              replied = true;
              if (data.state === "start") {
                updateAssistant(assistantId, (message) => ({
                  ...message,
                  toolCalls: [
                    ...message.toolCalls,
                    {
                      id: data.id as string,
                      name: data.name as string,
                      args: (data.args as Record<string, unknown>) ?? {},
                      argsTruncated: Boolean(data.argsTruncated),
                      result: null,
                      resultTruncated: false,
                      state: "running" as const,
                      durationMs: null,
                    },
                  ],
                }));
              } else {
                // Matched by tool call id: a step can run two calls of the same
                // tool in parallel, and matching by name resolved the wrong one.
                updateAssistant(assistantId, (message) => ({
                  ...message,
                  toolCalls: message.toolCalls.map((call): ToolCallView =>
                    call.id === data.id
                      ? {
                          ...call,
                          state: data.ok ? "ok" : "error",
                          result: (data.result as string) ?? "",
                          resultTruncated: Boolean(data.resultTruncated),
                          durationMs: (data.durationMs as number | null) ?? null,
                        }
                      : call,
                  ),
                }));
              }
              break;
            case "error": {
              const message = (data.message as string) ?? "Something went wrong.";
              failed = true;
              setError(message);
              toast.error(message);
              break;
            }
            case "done":
              saved = Boolean(data.saved);
              stopped = data.status === "stopped";
              if (stopped) {
                updateAssistant(assistantId, (message) => ({ ...message, status: "stopped" }));
              }
              if (data.mutated) {
                // Server actions already revalidated; refresh re-renders the
                // boards/sidebar from fresh data behind the chat.
                router.refresh();
              }
              break;
          }
        };

        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let boundary = buffer.indexOf("\n\n");
          while (boundary !== -1) {
            const frame = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf("\n\n");

            let eventName = "message";
            let dataLine = "";
            for (const line of frame.split("\n")) {
              if (line.startsWith("event: ")) eventName = line.slice(7).trim();
              else if (line.startsWith("data: ")) dataLine += line.slice(6);
            }
            if (!dataLine) continue;
            try {
              handleEvent(eventName, JSON.parse(dataLine));
            } catch {
              // Malformed frame — skip.
            }
          }
        }
      } catch (cause) {
        if (!controller.signal.aborted) {
          failed = true;
          const message = cause instanceof Error ? cause.message : "Something went wrong.";
          setError(message);
          toast.error(message);
        }
      } finally {
        setIsStreaming(false);
        // Leaving for another chat is not a failure to hand the text back for.
        const left = controller.signal.reason === LEFT_CHAT;
        if (!left && (!accepted || (failed && !replied))) keepText();
        setMessages((current) => {
          const answered = current.some(
            (message) => message.id === assistantId && (message.text || message.toolCalls.length > 0),
          );
          return current
            // A message the server never accepted is only in the box. An
            // assistant bubble that ended up completely empty is dropped.
            .filter((message) =>
              message.id === userId
                ? accepted
                : message.id !== assistantId || message.text || message.toolCalls.length > 0,
            )
            .map((message) =>
              // What was stopped or failed part way still counts as a reply.
              message.id === userId && !saved && !answered
                ? { ...message, unanswered: true }
                : message,
            );
        });
      }
    },
    [conversationId, isStreaming, router, updateAssistant],
  );

  // The load asked for last wins: switching chats twice must not let the slower
  // answer replace the chosen one.
  const loadRef = React.useRef<string | null>(null);

  // A reply this page is not streaming (it was closed, or another tab sent it):
  // show each step as it is saved, until it ends.
  const watch = React.useCallback(
    async (chatId: string, turnId: string) => {
      turnRef.current = { id: turnId, known: true, stopping: false };
      setIsStreaming(true);
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, WATCH_EVERY_MS));
        if (loadRef.current !== chatId || turnRef.current?.id !== turnId) return;
        const payload: SavedChat | null = await fetch(`/api/chat/conversations/${chatId}`)
          .then((response) => (response.ok ? response.json() : null))
          .catch(() => null);
        if (loadRef.current !== chatId || turnRef.current?.id !== turnId) return;
        if (!payload) continue;
        setMessages(withPlaceholder(payload));
        if (payload.activeTurnId !== turnId) break;
      }
      setIsStreaming(false);
      router.refresh();
    },
    [router],
  );

  const loadConversation = React.useCallback(async (id: string) => {
    abortRef.current?.abort(LEFT_CHAT);
    loadRef.current = id;
    // Text typed for another chat does not follow into this one.
    if (chatIdRef.current && chatIdRef.current !== id) setDraft("");
    setIsLoading(true);
    setError(null);
    setLoadError(null);
    try {
      const response = await fetch(`/api/chat/conversations/${id}`);
      if (response.status === 404) {
        if (loadRef.current === id) setLoadError("not-found");
        return;
      }
      if (!response.ok) throw new Error();
      // The replay route now rebuilds the full call shape — arguments, result
      // and real ok/error state — so it is used as-is.
      const payload = (await response.json()) as SavedChat;
      if (loadRef.current !== id) return;
      setConversationId(id);
      setMessages(withPlaceholder(payload));
      if (payload.activeTurnId) void watch(id, payload.activeTurnId);
      else setIsStreaming(false);
    } catch {
      if (loadRef.current !== id) return;
      setLoadError("failed");
      // The widget has no screen of its own for this, so it shows the line.
      setError("Could not load this conversation.");
    } finally {
      if (loadRef.current === id) setIsLoading(false);
    }
  }, [watch]);

  // Asks the server to stop. The stream stays open until it has, so the screen
  // shows exactly what was saved.
  const stop = React.useCallback(() => {
    const turn = turnRef.current;
    if (!turn) return;
    turn.stopping = true;
    if (!turn.known) return;
    void requestStop(turn.id)
      .catch(() => false)
      .then((asked) => {
        if (asked) return;
        toast.error("Could not stop the reply. Check your connection and try again.");
      });
  }, []);

  const reset = React.useCallback(() => {
    abortRef.current?.abort(LEFT_CHAT);
    loadRef.current = null;
    setDraft("");
    setIsLoading(false);
    setMessages([]);
    setConversationId(null);
    setError(null);
    setLoadError(null);
    setIsStreaming(false);
  }, []);

  return {
    draft,
    setDraft,
    messages,
    conversationId,
    isStreaming,
    isLoading,
    error,
    loadError,
    send,
    stop,
    loadConversation,
    reset,
  };
}
