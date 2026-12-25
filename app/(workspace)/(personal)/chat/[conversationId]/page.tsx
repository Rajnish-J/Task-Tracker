import { getCurrentUserId } from "@/lib/auth-session";

export const dynamic = "force-dynamic";

// One saved conversation. Ownership is enforced when the client loads it
// (GET /api/chat/conversations/[id] 404s on someone else's id), so this page
// only needs the same auth guard as its sibling. The screen is in layout.tsx.
export default async function Page() {
  await getCurrentUserId();
  return null;
}
