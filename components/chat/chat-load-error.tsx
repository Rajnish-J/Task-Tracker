"use client";

import { MessageSquareOff, TriangleAlert } from "lucide-react";

import { Button } from "@/components/ui/button";

type ChatLoadErrorProps = {
  kind: "not-found" | "failed";
  onRetry: () => void;
  onNewChat: () => void;
  onAllChats: () => void;
};

// Shown in place of the conversation, with no composer: there is no chat here to
// send into.
export function ChatLoadError({ kind, onRetry, onNewChat, onAllChats }: ChatLoadErrorProps) {
  const missing = kind === "not-found";
  const Icon = missing ? MessageSquareOff : TriangleAlert;

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
      <Icon className="size-8 text-muted-foreground" />
      <h1 className="text-xl font-semibold">
        {missing ? "Chat not found" : "Could not load this chat"}
      </h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        {missing
          ? "It may have been deleted, or the link is wrong."
          : "Check your connection and try again."}
      </p>
      <div className="mt-1 flex flex-wrap justify-center gap-2">
        {missing ? null : <Button onClick={onRetry}>Retry</Button>}
        <Button variant={missing ? "default" : "outline"} onClick={onNewChat}>
          New chat
        </Button>
        <Button variant="outline" onClick={onAllChats}>
          All chats
        </Button>
      </div>
    </div>
  );
}
