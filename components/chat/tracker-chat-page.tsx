"use client";

import { ChatPage } from "@/components/chat/chat-page";
import { FinanceHeader } from "@/components/finance/finance-header";
import { HealthHeader } from "@/components/health/health-header";

// The chat page inside Health and Finance (CHAT-TRACK-05). Their pages scroll
// as a whole, but a chat scrolls its messages and keeps the message box in
// view, so it is given exactly the height the frame has left: the viewport less
// the card's margins and the page's padding, or less the dock on phones.
const FRAME =
  "flex h-[calc(100svh-2rem-var(--dock-clearance))] min-h-96 flex-col md:h-[calc(100svh-5.875rem)]";

export function HealthChatPage() {
  return (
    <div className={FRAME}>
      <ChatPage
        tracker="health"
        header={(history) => <HealthHeader title="Chat" showRange={false} actions={history} />}
      />
    </div>
  );
}

export function FinanceChatPage() {
  return (
    <div className={FRAME}>
      <ChatPage
        tracker="finance"
        // No add button: on phones it would cover the message box.
        header={(history) => <FinanceHeader title="Chat" showAdd={false} actions={history} />}
      />
    </div>
  );
}
