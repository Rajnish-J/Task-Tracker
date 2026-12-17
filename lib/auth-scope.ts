import { auth } from "@/lib/auth";
import { beginUserContext } from "@/lib/db/user-context";

// Drop-in for `auth.api.getSession` that also scopes the rest of this request's
// database access to the signed-in user (row-level security). Must be called
// directly, so the context is entered before the first await.
export async function getScopedSession(headers: Headers | Promise<Headers>) {
  const holder = beginUserContext();
  const session = await auth.api.getSession({ headers: await headers });
  holder.uid = session?.user.id;
  return session;
}
