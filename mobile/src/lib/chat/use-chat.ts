import { useQueryClient } from "@tanstack/react-query";
import { fetch as streamingFetch } from "expo/fetch";
import { useCallback, useEffect, useRef, useState } from "react";

import type { ChatMessageView } from "@/lib/ai/chat-types";
import {
  applyEvent,
  chatRequest,
  CONNECTION_LOST,
  markInterrupted,
  newTurnId,
  settleReply,
} from "@/lib/ai/client/messages";
import { createSseParser } from "@/lib/ai/client/sse";
import { MAX_MESSAGE_CHARS } from "@/lib/ai/limits";
import type { Preferences } from "@/lib/preferences";
import { chatApi, chatFetch } from "~/lib/api/client";
import { isOnline, OFFLINE_MESSAGE } from "~/lib/data/online";

import {
  conversationKey,
  conversationQuery,
  CONVERSATIONS_KEY,
  useConversation,
} from "./conversations";

let localId = 0;
const nextId = () => `local-${++localId}`;

const requestStop = (turnId: string) =>
  chatApi(`/turns/${turnId}/stop`, { method: "POST" }).catch(() => undefined);

// One chat screen: the saved messages, plus the replies streamed while it's open.
export function useChat(savedId: string | null) {
  const queryClient = useQueryClient();
  // The chat read from the server. Set on retry for one that began on this screen.
  const [loadedId, setLoadedId] = useState(savedId);
  const saved = useConversation(loadedId);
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
  const isLoading = !!loadedId && !history && !live;
  // The message whose stream broke off.
  const [lost, setLost] = useState<{ turnId: string; text: string; chat: Preferences["chat"] } | null>(null);

  const send = useCallback(
    async (text: string, chat: Preferences["chat"], retryId?: string) => {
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
      setLost(null);
      setIsStreaming(true);
      const replyId = nextId();
      const userId = nextId();
      const turn = { id: retryId ?? newTurnId(), known: false, stopping: false };
      turnRef.current = turn;
      setLive((current) => [
        ...(current ?? history ?? []),
        { id: userId, role: "user", text: trimmed, toolCalls: [] },
        { id: replyId, role: "assistant", text: "", toolCalls: [] },
      ]);

      let cid = conversationId;
      void (async () => {
        // accepted: the server answered. ended: it said the reply was over.
        let accepted = false;
        let ended = false;
        try {
          const response = await chatFetch(
            "",
            { method: "POST", body: chatRequest(trimmed, cid, chat, turn.id), signal: controller.signal },
            streamingFetch as unknown as typeof fetch,
          );
          accepted = true;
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
                continue;
              }
              if (event.event === "done") ended = true;
              if (event.event === "error") setError(String(event.data.message ?? "Something went wrong."));
              // The assistant changed tasks: reload the boards behind the chat.
              if (event.event === "done" && event.data.mutated) void queryClient.invalidateQueries({ queryKey: ["space"] });
              setLive((current) => current && current.map((m) => (m.id === replyId ? applyEvent(m, event) : m)));
            }
          }
        } catch (e) {
          if (!controller.signal.aborted && !accepted) setError(e instanceof Error ? e.message : "Something went wrong.");
        } finally {
          abortRef.current = null;
          turnRef.current = null;
          setIsStreaming(false);
          // A stream that ends without saying it is done was cut off.
          if (accepted && !ended && !controller.signal.aborted) {
            setError(CONNECTION_LOST);
            setLost({ turnId: turn.id, text: trimmed, chat });
            setLive((current) => current && current.map((m) => (m.id === replyId ? markInterrupted(m) : m)));
          } else {
            // Drop a reply that ended up completely empty.
            setLive((current) => current && settleReply(current, userId, replyId));
          }
          if (cid) void queryClient.invalidateQueries({ queryKey: conversationKey(cid) });
          void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
        }
      })();
      return true;
    },
    [conversationId, history, isLoading, queryClient],
  );

  // Shows what the server saved, then sends the message again under the same id
  // if it never arrived.
  const retry = useCallback(async () => {
    if (!lost || abortRef.current) return;
    if (conversationId) {
      try {
        const data = await queryClient.fetchQuery({ ...conversationQuery(conversationId), staleTime: 0 });
        setLoadedId(conversationId);
        setLive(null);
        if (data.messages.some((m) => m.turnId === lost.turnId)) {
          setError(null);
          setLost(null);
          return;
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : CONNECTION_LOST);
        return;
      }
    }
    await send(lost.text, lost.chat, lost.turnId);
  }, [conversationId, lost, queryClient, send]);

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

  return { messages, saved, isLoading, isStreaming: isStreaming || !!activeTurnId, error, send, stop, retry: lost ? retry : undefined };
}
