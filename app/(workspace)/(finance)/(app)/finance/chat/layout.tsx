import type { Metadata } from "next";

import { FinanceChatPage } from "@/components/chat/tracker-chat-page";

export const metadata: Metadata = { title: "Chat" };

// One chat screen for a new chat and for /finance/chat/<id>, kept here so that
// giving a new chat its address does not remount it (as in /chat).
export default function FinanceChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <FinanceChatPage />
      {children}
    </>
  );
}
