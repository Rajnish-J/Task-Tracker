"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { PanelLeftIcon } from "lucide-react";

import { ChatHero } from "@/components/chat/chat-hero";
import { ChatLoadError } from "@/components/chat/chat-load-error";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ConversationList } from "@/components/chat/conversation-list";
import { INTROS, PAGE_INTRO, PAGE_TEMPLATES, TEMPLATES } from "@/components/chat/templates";
import { TrackerNotice } from "@/components/chat/tracker-notice";
import { useChat } from "@/components/chat/use-chat";
import { HeaderTrailing } from "@/components/header-slots";
import { Button } from "@/components/ui/button";
import { useChatPreferences, useTrackerStart } from "@/hooks/use-chat-preferences";
import type { ConsentTracker } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

// The /chat page: message panel (hero when empty | conversation panel),
// with past conversations in a full-height drawer opened via the top-right button.
//
// Health and Finance show the same screen inside their own frame
// (tracker-chat-page.tsx): `tracker` names it, and `header` places the history
// button, since those frames have no site header.
export function ChatPage({
  tracker,
  header,
}: {
  tracker?: ConsentTracker;
  header?: (history: React.ReactNode) => React.ReactNode;
} = {}) {
  const base = tracker ? `/${tracker}/chat` : "/chat";
  const { asking, decline, starts } = useTrackerStart(tracker ?? "tasks");
  const router = useRouter();
  // Present on /chat/[conversationId]; absent on /chat, which is a new chat.
  const { conversationId } = useParams<{ conversationId?: string }>();
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const chat = useChat({ surface: "page", conversationId });

  // Load the conversation the address names, and clear back to a blank chat on
  // /chat. Runs only when the address changes: a new chat learns its id from the
  // reply stream before the address does, and must not be cleared by that.
  const { loadConversation, reset } = chat;
  const activeRef = React.useRef({ id: chat.conversationId, chat: chat.chat });
  React.useEffect(() => {
    activeRef.current = { id: chat.conversationId, chat: chat.chat };
  });
  // The chat on this page that is still waiting for its address.
  const pendingRef = React.useRef<unknown>(chat.handedOver);
  React.useEffect(() => {
    if (conversationId) void loadConversation(conversationId);
    else if (activeRef.current.id && activeRef.current.chat !== pendingRef.current) reset();
  }, [conversationId, loadConversation, reset]);

  // Give a new conversation a URL once it has one, so a refresh returns to it,
  // and re-render the server layout so it appears in the sidebar. `replace`, not
  // `push`: Back should leave /chat, not return to the blank page we were on.
  React.useEffect(() => {
    if (conversationId) {
      pendingRef.current = null;
    } else if (!chat.conversationId) {
      pendingRef.current = chat.chat;
    } else if (pendingRef.current === chat.chat) {
      pendingRef.current = null;
      router.replace(`${base}/${chat.conversationId}`);
      router.refresh();
    }
  }, [base, chat.chat, chat.conversationId, conversationId, router]);

  // Model, tool switches, persisted per browser and shared with
  // the floating widget.
  const preferences = useChatPreferences();
  const { enabledTools, model } = preferences;

  const send = React.useCallback(
    (text: string) => chat.send(text, { enabledTools, model, conversationId, page: tracker }),
    [chat, enabledTools, model, conversationId, tracker],
  );

  const composerSettings = {
    disabledTools: preferences.disabledTools,
    onToggleTool: preferences.toggleTool,
    onToggleTools: preferences.toggleTools,
    model: preferences.model,
    onModelChange: preferences.setModel,
    draft: chat.draft,
    onDraftChange: chat.setDraft,
    // Until the chat in the address has loaded, a message could go elsewhere.
    sendBlocked:
      chat.isLoading || Boolean(conversationId && conversationId !== chat.conversationId),
  };

  // The address has moved on and its chat is not here yet.
  const elsewhere = Boolean(
    conversationId && chat.conversationId && conversationId !== chat.conversationId,
  );

  // `!conversationId` covers the first render of /chat/[id], before the load
  // effect has run — without it the hero flashes on the way into a saved chat.
  const showHero =
    !conversationId && chat.messages.length === 0 && !chat.isLoading && !chat.conversationId;

  // Only for the chat in the address, and only while it is not on screen.
  const loadError =
    conversationId && conversationId !== chat.conversationId && !chat.isLoading
      ? chat.loadError
      : null;

  const historyButton = (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label="Conversation history"
      onClick={() => setHistoryOpen(true)}
    >
      <PanelLeftIcon className="size-4" />
    </Button>
  );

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
    <div className={cn("flex h-full min-w-0 flex-1 flex-col overflow-hidden", !showHero && !tracker && "max-md:pb-(--dock-clearance)")}>
      {header ? header(historyButton) : <HeaderTrailing>{historyButton}</HeaderTrailing>}
      <ConversationList
        activeId={chat.conversationId}
        refreshKey={chat.listVersion}
        // Navigate rather than swapping state directly — the URL is the source
        // of truth and the effect above does the loading.
        onSelect={(id) => {
          setHistoryOpen(false);
          router.push(`${base}/${id}`);
        }}
        onNew={() => {
          setHistoryOpen(false);
          router.push(base);
        }}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
      />
      {loadError && conversationId ? (
        <ChatLoadError
          kind={loadError}
          onRetry={() => void loadConversation(conversationId)}
          onNewChat={() => router.push(base)}
          // The list page is in Tasks; here the drawer shows the same chats.
          onAllChats={() => (tracker ? setHistoryOpen(true) : router.push("/chats"))}
        />
      ) : showHero ? (
        <ChatHero
          onSubmit={send}
          intro={tracker ? INTROS[starts] : PAGE_INTRO}
          templates={tracker ? TEMPLATES[starts] : PAGE_TEMPLATES}
          notice={asking ? <TrackerNotice tracker={asking} onDecline={decline} /> : undefined}
          nested={Boolean(tracker)}
          {...composerSettings}
        />
      ) : (
        <ChatPanel
          // Another chat's messages never show under this address.
          messages={elsewhere ? [] : chat.messages}
          isStreaming={chat.isStreaming}
          isLoading={chat.isLoading || elsewhere}
          error={elsewhere ? null : chat.error}
          onSend={send}
          onStop={chat.stop}
          onAgain={() => chat.again({ enabledTools, model, conversationId, page: tracker })}
          onDecide={chat.decide}
          onRetry={chat.canRetry ? () => void chat.retry() : undefined}
          {...composerSettings}
        />
      )}
    </div>
  );
}
