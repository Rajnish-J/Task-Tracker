import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { getCurrentUserId } from "@/lib/auth-session";

// Authoritative session check for the health layouts (proxy.ts only checks
// that a cookie exists). A missing session — or a failed lookup — goes to
// /login with a return path instead of rendering a 500.
export async function requireHealthSession(returnTo = "/health") {
  let session: Awaited<ReturnType<typeof auth.api.getSession>> = null;
  try {
    session = await auth.api.getSession({ headers: await headers() });
  } catch {
    session = null;
  }
  // redirect() throws, so it must stay outside the try block.
  if (!session) {
    redirect(`/login?redirect=${encodeURIComponent(returnTo)}`);
  }
  return session;
}

// The signed-in user's id for every health read and write (spec 10
// HT-VALID-03). Redirects to /login without a session. The id only ever comes
// from the session cookie: no health loader, action or route accepts a userId
// or a teamId from the request, and every query is scoped by this id.
export async function getHealthUserId(): Promise<string> {
  return getCurrentUserId();
}

// For route handlers, which answer with a status instead of redirecting:
// the user's id, or null without a (valid) session.
export async function getHealthApiUserId(): Promise<string | null> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    return session?.user.id ?? null;
  } catch {
    return null;
  }
}
