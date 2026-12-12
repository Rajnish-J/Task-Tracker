import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";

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
