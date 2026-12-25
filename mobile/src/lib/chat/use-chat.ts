import { useQueryClient } from "@tanstack/react-query";
import { fetch as streamingFetch } from "expo/fetch";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ChatMessageView } from "@/lib/ai/chat-types";
import type { Preferences } from "@/lib/preferences";
import { chatApi, chatFetch } from "~/lib/api/client";
import { isOnline, OFFLINE_MESSAGE } from "~/lib/data/online";

import { conversationKey, CONVERSATIONS_KEY, useConversation } from "./conversations";
import { applyEvent, chatRequest, MAX_MESSAGE_CHARS } from "./messages";
import { createSseParser } from "./sse";

let localId = 0;
const nextId = () => `local-${++localId}`;

// Unique per message, so the server can tell a repeat from a new one.
const nextTurnId = () => `app-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;

const requestStop = (turnId: string) =>
  chatApi(`/turns/${turnId}/stop`, { method: "POST" }).catch(() => undefined);

// One chat screen: the saved messages, plus the replies streamed while it's open.
export function useChat(savedId: string | null) {
  const queryClient = useQueryClient();
  const saved = useConversation(savedId);
  // null until the first send; from then the screen's own list is the truth, so
  // a background refetch can't show a message twice.
  const [live, setLive] = useState<ChatMessageView[] | null>(null);
  const [conversationId, setConversationId] = useState(savedId);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // The reply being streamed. known: the server has its turn, so it can be asked to stop.
  const turnRef = useRef<{ id: string; known: boolean; stopping: boolean } | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const history = saved.data?.messages;
  const messages = live ?? history ?? [];
  const isLoading = !!savedId && !history && !live;

  const send = useCallback(
    async (text: string, chat: Preferences["chat"]) => {
      const trimmed = text.trim();
      // False tells the composer to keep what was typed.
      if (!trimmed || abortRef.current || isLoading) return false;
      if (trimmed.length > MAX_MESSAGE_CHARS) {
        setError(`That message is too long. Trim it to ${MAX_MESSAGE_CHARS.toLocaleString()} characters.`);
        return false;
      }
      if (!isOnline()) {
        setError(OFFLINE_MESSAGE);
        return false;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setError(null);
      setIsStreaming(true);
      const replyId = nextId();
      const turn = { id: nextTurnId(), known: false, stopping: false };
      turnRef.current = turn;
      setLive((current) => [
        ...(current ?? history ?? []),
        { id: nextId(), role: "user", text: trimmed, toolCalls: [] },
        { id: replyId, role: "assistant", text: "", toolCalls: [] },
      ]);

      let cid = conversationId;
      void (async () => {
        try {
          const response = await chatFetch(
            "",
            { method: "POST", body: chatRequest(trimmed, cid, chat, turn.id), signal: controller.signal },
            streamingFetch as unknown as typeof fetch,
          );
          const reader = response.body!.getReader();
          const decoder = new TextDecoder();
          const parse = createSseParser();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            for (const event of parse(decoder.decode(value, { stream: true }))) {
              if (event.event === "meta") {
                turn.known = true;
                if (turn.stopping) void requestStop(turn.id);
                cid = String(event.data.conversationId);
                setConversationId(cid);
                void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
              } else if (event.event === "error") {
                setError(String(event.data.message ?? "Something went wrong."));
              } else if (event.event === "done") {
                // The assistant changed tasks: reload the boards behind the chat.
                if (event.data.mutated) void queryClient.invalidateQueries({ queryKey: ["space"] });
                if (event.data.status === "stopped") {
                  setLive((current) => current && current.map((m) => (m.id === replyId ? { ...m, status: "stopped" } : m)));
                }
              } else {
                setLive((current) => current && current.map((m) => (m.id === replyId ? applyEvent(m, event) : m)));
              }
            }
          }
        } catch (e) {
          if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Something went wrong.");
        } finally {
          abortRef.current = null;
          turnRef.current = null;
          setIsStreaming(false);
          // Drop a reply that ended up completely empty.
          setLive((current) => current && current.filter((m) => m.id !== replyId || m.text || m.toolCalls.length));
          if (cid) void queryClient.invalidateQueries({ queryKey: conversationKey(cid) });
          void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
        }
      })();
      return true;
    },
    [conversationId, history, isLoading, queryClient],
  );

  // A reply this screen is not streaming: the app was closed while it was written.
  const activeTurnId = live ? null : (saved.data?.activeTurnId ?? null);

  // Leaving the screen does not stop a reply; asking the server does.
  const stop = useCallback(() => {
    const turn = turnRef.current;
    if (turn) {
      turn.stopping = true;
      if (turn.known) void requestStop(turn.id);
    } else if (activeTurnId) void requestStop(activeTurnId);
  }, [activeTurnId]);

  return { messages, saved, isLoading, isStreaming: isStreaming || !!activeTurnId, error, send, stop };
}
