"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Expand, History, MessageCircle, SquarePen, X } from "lucide-react";

import type { ChatComposerHandle } from "@/components/chat/chat-composer";
import { ChatPanel } from "@/components/chat/chat-panel";
import { ConversationList } from "@/components/chat/conversation-list";
import { INTROS, TEMPLATES } from "@/components/chat/templates";
import { TrackerNotice } from "@/components/chat/tracker-notice";
import { useChat } from "@/components/chat/use-chat";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useChatPreferences, useTrackerStart } from "@/hooks/use-chat-preferences";
import { chatPathOf, isChatPage, trackerOfPage } from "@/lib/ai/tool-catalog";
import { cn } from "@/lib/utils";

// Floating mini-chat available on every workspace page. Hidden on the full chat
// pages (they own that surface). It is the same assistant as the
// page — same conversations, same settings, same in-flight replies — in a
// smaller frame.
export function ChatWidget() {
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const [historyOpen, setHistoryOpen] = React.useState(false);
  // ConversationList fetches as soon as it mounts, and this widget is on every
  // workspace page — so it is not mounted until the user actually asks for it.
  const [historyMounted, setHistoryMounted] = React.useState(false);
  const composerRef = React.useRef<ChatComposerHandle>(null);

  const chat = useChat({ surface: "widget" });

  // Same per-browser settings the /chat page uses, so a model or tool change in
  // one surface applies to the other.
  const preferences = useChatPreferences();
  const page = trackerOfPage(pathname) ?? "tasks";
  // Health and Finance are asked for before the assistant reads them.
  const { asking, decline, starts } = useTrackerStart(page);

  if (isChatPage(pathname)) {
    return null;
  }

  const options = { enabledTools: preferences.enabledTools, model: preferences.model, page };
  const send = (text: string) => chat.send(text, options);

  const startNewChat = () => {
    chat.reset();
    setHistoryOpen(false);
  };

  const openHistory = () => {
    setHistoryMounted(true);
    setHistoryOpen(true);
  };

  const emptyState = asking ? (
    <div className="flex h-full flex-col justify-center">
      <TrackerNotice tracker={asking} onDecline={decline} />
    </div>
  ) : (
    <div className="flex h-full flex-col justify-center gap-3 px-1">
      <p className="text-center text-sm text-muted-foreground">
        {INTROS[starts]}
      </p>
      <div className="space-y-1.5">
        {TEMPLATES[starts].map((template) => (
          <button
            key={template.label}
            type="button"
            onClick={() => {
              // Same split as the hero: only the fully-formed prompt sends; the
              // rest prefill so the user completes the sentence.
              if (template.autoSend) void send(template.prompt);
              else composerRef.current?.setDraft(template.prompt);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors hover:bg-accent"
          >
            <template.icon className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate">{template.label}</span>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <>
      {open ? (
        <div className="fixed right-4 bottom-4 z-50 flex print:hidden h-[560px] max-h-[calc(100svh-2rem)] w-[380px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border bg-background shadow-xl">
          <div className="flex items-center justify-between border-b px-3 py-2">
            <span className="text-sm font-semibold">Assistant</span>
            <div className="flex items-center gap-0.5">
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="New chat"
                      onClick={startNewChat}
                      disabled={chat.messages.length === 0}
                    />
                  }
                >
                  <SquarePen className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>New chat</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Conversation history"
                      onClick={openHistory}
                    />
                  }
                >
                  <History className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>History</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Open full chat page"
                      render={
                        <Link
                          href={
                            chat.conversationId
                              ? `${chatPathOf(pathname)}/${chat.conversationId}`
                              : chatPathOf(pathname)
                          }
                          onClick={(event) => {
                            // A modified click opens another tab, which has its own store.
                            if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                            if (!chat.conversationId && chat.messages.length) chat.handOver();
                          }}
                        />
                      }
                    />
                  }
                >
                  <Expand className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent>Open full chat</TooltipContent>
              </Tooltip>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Close chat"
                onClick={() => setOpen(false)}
              >
                <X className="size-4" />
              </Button>
            </div>
          </div>
          <ChatPanel
            messages={chat.messages}
            isStreaming={chat.isStreaming}
            isLoading={chat.isLoading}
            error={chat.error}
            emptyState={emptyState}
            composerRef={composerRef}
            onSend={send}
            onStop={chat.stop}
            onAgain={() => chat.again(options)}
            onDecide={chat.decide}
            onRetry={chat.canRetry ? () => void chat.retry() : undefined}
            disabledTools={preferences.disabledTools}
            onToggleTool={preferences.toggleTool}
            onToggleTools={preferences.toggleTools}
            model={preferences.model}
            onModelChange={preferences.setModel}
            sendBlocked={chat.isLoading}
            draft={chat.draft}
            onDraftChange={chat.setDraft}
          />
        </div>
      ) : (
        <Button
          size="icon"
          aria-label="Open assistant chat"
          // Phones: above the floating dock, and in Finance above its add button.
          className={cn(
            "fixed right-4 bottom-4 z-50 size-12 rounded-full shadow-lg print:hidden",
            page === "finance"
              ? "max-md:right-5 max-md:bottom-[calc(var(--dock-clearance)+4.5rem)]"
              : "max-md:bottom-(--dock-clearance)",
          )}
          onClick={() => setOpen(true)}
        >
          <MessageCircle className="size-5" />
        </Button>
      )}

      {/* Rendered outside the panel so the drawer is not clipped by its
          overflow-hidden frame. */}
      {historyMounted ? (
        <ConversationList
          activeId={chat.conversationId}
          refreshKey={chat.listVersion}
          onSelect={(id) => {
            void chat.loadConversation(id);
            setHistoryOpen(false);
            setOpen(true);
          }}
          onNew={startNewChat}
          open={historyOpen}
          onOpenChange={setHistoryOpen}
        />
      ) : null}
    </>
  );
}
