"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import type { ChatMessageView, ToolCallView, ToolSelectionView } from "@/components/chat/types";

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

let clientMessageId = 0;
const nextId = () => `local-${++clientMessageId}`;

// Mirrors MAX_MESSAGE_CHARS in app/api/chat/route.ts.
const MAX_MESSAGE_CHARS = 20_000;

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
  const abortRef = React.useRef<AbortController | null>(null);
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

      // Caught here so a long paste fails instantly with a useful message
      // instead of a round trip. Must match MAX_MESSAGE_CHARS in the route.
      if (trimmed.length > MAX_MESSAGE_CHARS) {
        const message = `That message is too long (${trimmed.length.toLocaleString()} characters) — trim it to ${MAX_MESSAGE_CHARS.toLocaleString()}, or split it across two messages.`;
        setError(message);
        toast.error(message);
        return;
      }

      const targetId = options.conversationId ?? conversationId;
      setError(null);
      const userId = nextId();
      const assistantId = nextId();
      // Set once the server says the reply is stored.
      let saved = false;
      setMessages((current) => [
        ...current,
        { id: userId, role: "user", text: trimmed, toolCalls: [] },
        { id: assistantId, role: "assistant", text: "", toolCalls: [] },
      ]);
      setIsStreaming(true);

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
          }),
          signal: controller.signal,
        });

        if (!response.ok || !response.body) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? `Request failed (${response.status})`);
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        const handleEvent = (event: string, data: Record<string, unknown>) => {
          switch (event) {
            case "meta": {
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
              setError(message);
              toast.error(message);
              break;
            }
            case "done":
              saved = Boolean(data.saved);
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
        if (!(cause instanceof DOMException && cause.name === "AbortError")) {
          const message = cause instanceof Error ? cause.message : "Something went wrong.";
          setError(message);
          toast.error(message);
        }
      } finally {
        setIsStreaming(false);
        // Drop an assistant bubble that ended up completely empty.
        setMessages((current) =>
          current
            .filter(
              (message) =>
                message.id !== assistantId || message.text || message.toolCalls.length > 0,
            )
            .map((message) =>
              message.id === userId && !saved ? { ...message, unanswered: true } : message,
            ),
        );
      }
    },
    [conversationId, isStreaming, router, updateAssistant],
  );

  // The load asked for last wins: switching chats twice must not let the slower
  // answer replace the chosen one.
  const loadRef = React.useRef<string | null>(null);

  const loadConversation = React.useCallback(async (id: string) => {
    abortRef.current?.abort();
    loadRef.current = id;
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/chat/conversations/${id}`);
      if (!response.ok) throw new Error("Could not load this conversation.");
      // The replay route now rebuilds the full call shape — arguments, result
      // and real ok/error state — so it is used as-is.
      const payload = (await response.json()) as { messages: ChatMessageView[] };
      if (loadRef.current !== id) return;
      setConversationId(id);
      setMessages(payload.messages);
    } catch (cause) {
      if (loadRef.current !== id) return;
      const message = cause instanceof Error ? cause.message : "Could not load this conversation.";
      setError(message);
      toast.error(message);
    } finally {
      if (loadRef.current === id) setIsLoading(false);
    }
  }, []);

  // Abort an in-flight reply. Whatever streamed so far stays on screen, and the
  // server has already persisted each completed step.
  const stop = React.useCallback(() => {
    abortRef.current?.abort();
    setIsStreaming(false);
  }, []);

  const reset = React.useCallback(() => {
    abortRef.current?.abort();
    loadRef.current = null;
    setIsLoading(false);
    setMessages([]);
    setConversationId(null);
    setError(null);
    setIsStreaming(false);
  }, []);

  return {
    messages,
    conversationId,
    isStreaming,
    isLoading,
    error,
    send,
    stop,
    loadConversation,
    reset,
  };
}
