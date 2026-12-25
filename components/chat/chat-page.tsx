"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PanelLeftIcon } from "lucide-react";

import { ChatHero } from "@/components/chat/chat-hero";
import { ChatLoadError } from "@/components/chat/chat-load-error";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ConversationList } from "@/components/chat/conversation-list";
import { useChat } from "@/components/chat/use-chat";
import { HeaderTrailing } from "@/components/header-slots";
import { Button } from "@/components/ui/button";
import { useChatPreferences } from "@/hooks/use-chat-preferences";
import { cn } from "@/lib/utils";

// The /chat page: message panel (hero when empty | conversation panel),
// with past conversations in a full-height drawer opened via the top-right button.
export function ChatPage() {
  const router = useRouter();
  // Present on /chat/[conversationId]; absent on /chat, which is a new chat.
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [listRefreshKey, setListRefreshKey] = React.useState(0);
  const [historyOpen, setHistoryOpen] = React.useState(false);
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

  // Load the conversation the address names, and clear back to a blank chat on
  // /chat. Runs only when the address changes: a new chat learns its id from the
  // reply stream before the address does, and reacting to that would cancel the
  // reply being streamed.
  const { loadConversation, reset } = chat;
  const activeIdRef = React.useRef(chat.conversationId);
  React.useEffect(() => {
    activeIdRef.current = chat.conversationId;
  });
  React.useEffect(() => {
    if (conversationId) {
      if (conversationId !== activeIdRef.current) void loadConversation(conversationId);
    } else if (activeIdRef.current) {
      reset();
    }
  }, [conversationId, loadConversation, reset]);

  // Model, tool switches and auto-select, persisted per browser and shared with
  // the floating widget.
  const preferences = useChatPreferences();
  const { enabledTools, autoSelect, model } = preferences;

  const send = React.useCallback(
    (text: string) => chat.send(text, { enabledTools, autoSelect, model, conversationId }),
    [chat, enabledTools, autoSelect, model, conversationId],
  );

  const composerSettings = {
    disabledTools: preferences.disabledTools,
    onToggleTool: preferences.toggleTool,
    onToggleTools: preferences.toggleTools,
    autoSelect: preferences.autoSelect,
    onAutoSelectChange: preferences.setAutoSelect,
    model: preferences.model,
    onModelChange: preferences.setModel,
    draft: chat.draft,
    onDraftChange: chat.setDraft,
    // Until the chat in the address has loaded, a message could go elsewhere.
    sendBlocked:
      chat.isLoading || Boolean(conversationId && conversationId !== chat.conversationId),
  };

  // `!conversationId` covers the first render of /chat/[id], before the load
  // effect has run — without it the hero flashes on the way into a saved chat.
  const showHero =
    !conversationId && chat.messages.length === 0 && !chat.isLoading && !chat.conversationId;

  // Only for the chat in the address, and only while it is not on screen.
  const loadError =
    conversationId && conversationId !== chat.conversationId && !chat.isLoading
      ? chat.loadError
      : null;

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
        onSelect={(id) => {
          setHistoryOpen(false);
          router.push(`/chat/${id}`);
        }}
        onNew={() => {
          setHistoryOpen(false);
          router.push("/chat");
        }}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      />
      {loadError && conversationId ? (
        <ChatLoadError
          kind={loadError}
          onRetry={() => void loadConversation(conversationId)}
          onNewChat={() => router.push("/chat")}
          onAllChats={() => router.push("/chats")}
        />
      ) : showHero ? (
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
