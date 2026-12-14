"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { PanelLeftIcon } from "lucide-react";

import { ChatHero } from "@/components/chat/chat-hero";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ConversationList } from "@/components/chat/conversation-list";
import { useChat } from "@/components/chat/use-chat";
import { HeaderTrailing } from "@/components/header-slots";
import { Button } from "@/components/ui/button";
import { useChatPreferences } from "@/hooks/use-chat-preferences";
import { cn } from "@/lib/utils";

type ChatPageProps = {
  // Present on /chat/[conversationId]; absent on /chat, which is a new chat.
  conversationId?: string;
  openHistory?: boolean;
};

// The /chat page: message panel (hero when empty | conversation panel),
// with past conversations in a full-height drawer opened via the top-right button.
export function ChatPage({ conversationId, openHistory = false }: ChatPageProps) {
  const router = useRouter();
  const [listRefreshKey, setListRefreshKey] = React.useState(0);
  const [historyOpen, setHistoryOpen] = React.useState(openHistory);
  const chat = useChat({
    onConversationCreated: (id) => {
      setListRefreshKey((key) => key + 1);
      // Give the new conversation a URL so a refresh returns to it, and
      // re-render the server layout so it appears in the sidebar. `replace`,
      // not `push`: Back should leave /chat, not return to the blank page we
      // were just on.
      router.replace(`/chat/${id}`);
      router.refresh();
    },
  });

  // Sync the route into the hook: load the conversation named by the URL, and
  // clear back to a blank chat on /chat.
  //
  // The `chat.conversationId` guard is load-bearing. Sending the first message
  // sets the id from the SSE `meta` frame and then replaces the URL, so without
  // it this effect would fire mid-stream and refetch the conversation from the
  // server, wiping the reply as it was still arriving.
  const { loadConversation, reset, conversationId: activeId } = chat;
  React.useEffect(() => {
    if (conversationId) {
      if (conversationId !== activeId) void loadConversation(conversationId);
    } else if (activeId) {
      reset();
    }
  }, [conversationId, activeId, loadConversation, reset]);

  // Model, tool switches and auto-select, persisted per browser and shared with
  // the floating widget.
  const preferences = useChatPreferences();
  const { enabledTools, autoSelect, model } = preferences;

  const send = React.useCallback(
    (text: string) => chat.send(text, { enabledTools, autoSelect, model }),
    [chat, enabledTools, autoSelect, model],
  );

  const composerSettings = {
    disabledTools: preferences.disabledTools,
    onToggleTool: preferences.toggleTool,
    onToggleTools: preferences.toggleTools,
    autoSelect: preferences.autoSelect,
    onAutoSelectChange: preferences.setAutoSelect,
    model: preferences.model,
    onModelChange: preferences.setModel,
  };

  // `!conversationId` covers the first render of /chat/[id], before the load
  // effect has run — without it the hero flashes on the way into a saved chat.
  const showHero =
    !conversationId && chat.messages.length === 0 && !chat.isLoading && !chat.conversationId;

  return (
    // overflow-hidden here matches every sibling page (dashboard-shell,
    // settings-view, project-board-view, …): a flex item's default
    // min-height is "auto", which for a flex column with content resolves to
    // that content's own natural height, not 0 — so without this, this div
    // refuses to shrink to fit SidebarInset's now-clamped h-svh. The message
    // list would then overflow this div instead of its own scroll region, and
    // with the ancestor's overflow-hidden the excess (composer included) got
    // silently clipped instead of scrollable. overflow-hidden resets the
    // auto-minimum to 0, so ChatPanel's own overflow-y-auto region is what
    // ends up absorbing the growth, exactly as intended.
    // On phones the composer sits above the floating dock (the hero's own
    // scroll region already leaves room for it).
    <div className={cn("flex h-full min-w-0 flex-1 flex-col overflow-hidden", !showHero && "max-md:pb-(--dock-clearance)")}>
      <HeaderTrailing>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Conversation history"
          onClick={() => setHistoryOpen(true)}
        >
          <PanelLeftIcon className="size-4" />
        </Button>
      </HeaderTrailing>
      <ConversationList
        activeId={chat.conversationId}
        refreshKey={listRefreshKey}
        // Navigate rather than swapping state directly — the URL is the source
        // of truth and the effect above does the loading.
        onSelect={(id) => router.push(`/chat/${id}`)}
        onNew={() => router.push("/chat")}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      />
      {showHero ? (
        <ChatHero onSubmit={send} {...composerSettings} />
      ) : (
        <ChatPanel
          messages={chat.messages}
          isStreaming={chat.isStreaming}
          isLoading={chat.isLoading}
          error={chat.error}
          onSend={send}
          onStop={chat.stop}
          {...composerSettings}
        />
      )}
    </div>
  );
}
