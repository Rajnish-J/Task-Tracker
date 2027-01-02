import type { Metadata } from "next";

import { HealthChatPage } from "@/components/chat/tracker-chat-page";

export const metadata: Metadata = { title: "Chat" };

// One chat screen for a new chat and for /health/chat/<id>, kept here so that
// giving a new chat its address does not remount it (as in /chat).
export default function HealthChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <HealthChatPage />
      {children}
    </>
  );
}
