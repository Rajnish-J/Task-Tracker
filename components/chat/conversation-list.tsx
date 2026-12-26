"use client";

import * as React from "react";
import { Loader2, MessageSquare, Plus } from "lucide-react";

import type { ConversationSummary } from "@/components/chat/types";
import { ConversationRowMenu } from "@/components/conversation-row-menu";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

type ConversationListProps = {
  activeId: string | null;
  // Bump to re-fetch (e.g. after the first message of a new chat creates one).
  refreshKey: number;
  onSelect: (id: string) => void;
  onNew: () => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Full-height drawer of the /chat page: "New chat" + previous conversations.
export function ConversationList({
  activeId,
  refreshKey,
  onSelect,
  onNew,
  open,
  onOpenChange,
}: ConversationListProps) {
  const [items, setItems] = React.useState<ConversationSummary[] | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/chat/conversations")
      .then((response) => (response.ok ? response.json() : { conversations: [] }))
      .then((payload) => {
        if (!cancelled) setItems(payload.conversations ?? []);
      })
      .catch(() => {
        if (!cancelled) setItems([]);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="flex w-full flex-col gap-0 rounded-xl border p-0 data-[side=right]:inset-y-4 data-[side=right]:right-4 data-[side=right]:h-auto data-[side=right]:max-h-[calc(100vh-2rem)] sm:max-w-xs"
        >
          <SheetHeader>
            <SheetTitle>Conversations</SheetTitle>
          </SheetHeader>
          <div className="px-4 pb-3">
            <Button variant="outline" className="w-full justify-start gap-2" onClick={onNew}>
              <Plus className="size-4" />
              New chat
            </Button>
          </div>
          <ScrollArea className="min-h-0 flex-1" viewportClassName="px-2 pb-3">
            {items === null ? (
              <div className="flex justify-center py-6 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
              </div>
            ) : items.length === 0 ? (
              <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                No conversations yet
              </p>
            ) : (
              <ul className="space-y-0.5">
                {items.map((item) => (
                  <li key={item.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => onSelect(item.id)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent",
                        activeId === item.id && "bg-accent",
                      )}
                    >
                      <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />
                      <span className="truncate pr-5">{item.title}</span>
                    </button>
                    <ConversationRowMenu
                      conversation={item}
                      variant="drawer"
                      onRenamed={(title) =>
                        setItems((current) =>
                          (current ?? []).map((entry) =>
                            entry.id === item.id ? { ...entry, title } : entry,
                          ),
                        )
                      }
                      onDeleted={() => {
                        setItems((current) => (current ?? []).filter((entry) => entry.id !== item.id));
                        if (activeId === item.id) onNew();
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </>
  );
}
