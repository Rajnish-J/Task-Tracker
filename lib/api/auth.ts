import { NextResponse } from "next/server";
import { getScopedSession } from "@/lib/auth-scope";


import type { ApiFailure } from "./contracts";

export type ApiUser = { id: string; email: string; name: string; image: string | null };

export function apiFailure(code: string, message: string, fieldErrors: Record<string, string> = {}): ApiFailure {
  return { ok: false, code, message, fieldErrors };
}

export function unauthorized(): NextResponse<ApiFailure> {
  return NextResponse.json(apiFailure("unauthorized", "Sign in to continue."), { status: 401 });
}

// The signed-in user for an API request: from the session cookie or an
// `Authorization: Bearer` token. Null when there is none, or it is expired or
// revoked (never redirects, unlike getCurrentUserId).
export async function getApiUser(request: Request): Promise<ApiUser | null> {
  try {
    const session = await getScopedSession(request.headers);
    if (!session) return null;
    return {
      id: session.user.id,
      email: session.user.email,
      name: session.user.name,
      image: session.user.image ?? null,
    };
  } catch {
    return null;
  }
}
