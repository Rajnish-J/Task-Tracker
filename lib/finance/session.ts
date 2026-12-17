import { headers } from "next/headers";
import { getScopedSession } from "@/lib/auth-scope";
import { redirect } from "next/navigation";

import { getCurrentUserId } from "@/lib/auth-session";

// Authoritative session check for the finance layouts (proxy.ts only checks
// that a cookie exists). A missing session, or a failed lookup, goes to
// /login with a return path instead of rendering a 500.
export async function requireFinanceSession(returnTo = "/finance") {
  let session: Awaited<ReturnType<typeof getScopedSession>> = null;
  try {
    session = await getScopedSession(await headers());
  } catch {
    session = null;
  }
  // redirect() throws, so it must stay outside the try block.
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(returnTo)}`);
  }
  return session;
}

// The signed-in user's id for every finance read and write. Redirects to
// /login without a session. The id only ever comes from the session cookie:
// finance is personal-only, so no loader, action or route accepts a userId or
// a teamId from the request, and every query is scoped by this id.
export async function getFinanceUserId(): Promise<string> {
  return getCurrentUserId();
}

// For route handlers (downloads), which answer with a status instead of
// redirecting: the user's id, or null without a (valid) session.
export async function getFinanceApiUserId(): Promise<string | null> {
  try {
    const session = await getScopedSession(await headers());
    return session?.user.id ?? null;
  } catch {
    return null;
  }
}
