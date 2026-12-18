import { ChatsView } from "@/components/chats-view";
import { getCurrentUserId } from "@/lib/auth-session";
import { getAllConversations } from "@/lib/data";

export const dynamic = "force-dynamic";

// The full chat index behind the sidebar's "View all". getAllConversations is
// already scoped to the signed-in user, so no extra ownership check is needed.
export default async function Page() {
  const chats = await getAllConversations(await getCurrentUserId());
  return <ChatsView chats={chats} />;
}
