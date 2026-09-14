import { ChatPage } from "@/components/chat/chat-page";
import { getCurrentUserId } from "@/lib/auth-session";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ conversationId: string }> };

// One saved conversation. Ownership is enforced when the client loads it
// (GET /api/chat/conversations/[id] 404s on someone else's id), so this page
// only needs the same auth guard as its sibling.
export default async function Page({ params }: PageProps) {
  await getCurrentUserId();
  const { conversationId } = await params;
  return <ChatPage conversationId={conversationId} />;
}
