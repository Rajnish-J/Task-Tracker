import { ChatPage } from "@/components/chat/chat-page";

// /chat and /chat/<id> are different pages, but one chat screen. It lives here,
// in their shared layout, so that giving a new chat its address does not remount
// it and cancel the reply that is still arriving. It reads the id from the URL;
// the pages only guard access.
export default function ChatLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ChatPage />
      {children}
    </>
  );
}
