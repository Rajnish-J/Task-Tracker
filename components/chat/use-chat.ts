"use client";

import * as React from "react";

import { useChatStore } from "@/components/chat/chat-provider";
import type { SendOptions } from "@/components/chat/chat-store";

export type { SendOptions };

type UseChatOptions =
  // The floating widget shows whichever chat was opened last.
  | { surface: "widget" }
  // The /chat page shows the chat its address names, or a new one.
  | { surface: "page"; conversationId?: string };

// One chat surface's view of the shared store.
export function useChat(options: UseChatOptions) {
  const store = useChatStore();
  const active = React.useSyncExternalStore(store.subscribe, () => store.active, () => store.active);
  const listVersion = React.useSyncExternalStore(
    store.subscribe,
    () => store.listVersion,
    () => store.listVersion,
  );
  const address = options.surface === "page" ? options.conversationId : undefined;
  const onPage = options.surface === "page";
  const [handedOver] = React.useState(() => (onPage && !address ? store.handedOver : null));
  const [own, setOwn] = React.useState(() =>
    address ? store.open(address) : (handedOver ?? store.blank),
  );
  const chat = onPage ? own : active;
  const state = React.useSyncExternalStore(chat.subscribe, chat.get, chat.get);

  // What the page shows is what the widget opens with afterwards.
  React.useEffect(() => {
    if (!onPage) return;
    store.handOver(null);
    store.show(own);
  }, [onPage, own, store]);

  const loadConversation = React.useCallback(
    (id: string) => {
      const next = store.open(id);
      setOwn(next);
      store.show(next);
      return next.load(id);
    },
    [store],
  );

  // Called as the widget's link to the full page is followed.
  const handOver = React.useCallback(() => store.handOver(chat), [store, chat]);

  const reset = React.useCallback(() => setOwn(store.startNew()), [store]);

  return {
    ...state,
    // The chat object itself, to tell one new chat from another.
    chat,
    handedOver,
    handOver,
    listVersion,
    send: chat.send,
    stop: chat.stop,
    retry: chat.retry,
    again: chat.again,
    decide: chat.decide,
    setDraft: chat.setDraft,
    loadConversation,
    reset,
  };
}
