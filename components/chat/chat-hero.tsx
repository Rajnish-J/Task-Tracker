"use client";

import * as React from "react";

import {
  ChatComposer,
  type ChatComposerHandle,
  type ComposerSettings,
} from "@/components/chat/chat-composer";
import type { ChatTemplate } from "@/components/chat/templates";
import { ScrollArea } from "@/components/ui/scroll-area";

type ChatHeroProps = ComposerSettings & {
  onSubmit: (text: string) => void;
  intro: string;
  templates: ChatTemplate[];
  // Shown in place of the quick starts.
  notice?: React.ReactNode;
  // Inside a tracker's page, which has its own <h1> and room for the dock.
  nested?: boolean;
};

// Empty-conversation hero for the /chat page: centered title, big input card,
// quick-start templates.
export function ChatHero({ onSubmit, intro, templates, notice, nested, ...settings }: ChatHeroProps) {
  const composerRef = React.useRef<ChatComposerHandle>(null);
  const Title = nested ? "h2" : "h1";

  return (
    // A ScrollArea with min-h-0 for the same reason as chat-page.tsx's root:
    // on a short viewport the title + composer + template cards can exceed the
    // space SidebarInset actually has, and without it they would just get
    // silently clipped rather than scroll into view.
    <ScrollArea className="min-h-0 flex-1" viewportClassName={nested ? undefined : "max-md:pb-(--dock-clearance)"}>
    <div className="flex min-h-full flex-col items-center justify-center gap-8 px-4 py-10">
      <div className="text-center">
        <Title className="text-4xl font-bold tracking-tight">Ask anything</Title>
        <p className="mt-2 text-muted-foreground">
          {intro}
        </p>
      </div>

      <ChatComposer
        {...settings}
        ref={composerRef}
        onSubmit={onSubmit}
        size="hero"
        placeholder="Ask anything about your workspace…"
        className="w-full max-w-3xl"
      />

      {notice ? (
        <div className="w-full max-w-3xl">{notice}</div>
      ) : (
      <div className="w-full max-w-3xl">
        <p className="mb-3 text-center text-sm text-muted-foreground">
          Quick start with popular actions
        </p>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {templates.map((template) => (
            <button
              key={template.label}
              type="button"
              className="flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
              onClick={() => {
                if (template.autoSend) onSubmit(template.prompt);
                else composerRef.current?.setDraft(template.prompt);
              }}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                <template.icon className="size-4" />
              </span>
              <span className="text-sm font-medium">{template.label}</span>
            </button>
          ))}
        </div>
      </div>
      )}
    </div>
    </ScrollArea>
  );
}
