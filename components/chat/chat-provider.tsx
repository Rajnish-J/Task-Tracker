"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { ChatStore } from "@/components/chat/chat-store";

const ChatStoreContext = React.createContext<ChatStore | null>(null);

// Mounted in the root layout, so chats and their replies survive navigation.
export function ChatProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [store] = React.useState(() => new ChatStore());
  React.useEffect(() => {
    store.setRefresh(() => router.refresh());
  }, [router, store]);
  return <ChatStoreContext.Provider value={store}>{children}</ChatStoreContext.Provider>;
}

export function useChatStore() {
  const store = React.useContext(ChatStoreContext);
  if (!store) throw new Error("useChatStore needs a ChatProvider");
  return store;
}
