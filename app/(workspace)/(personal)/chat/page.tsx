import { getCurrentUserId } from "@/lib/auth-session";

export const dynamic = "force-dynamic";

// A new, unsaved chat. It gets a /chat/<id> URL as soon as the first message
// creates the conversation row. The screen itself is in layout.tsx.
export default async function Page() {
  // Auth guard — redirects to /login when signed out, like sibling pages.
  await getCurrentUserId();
  return null;
}
