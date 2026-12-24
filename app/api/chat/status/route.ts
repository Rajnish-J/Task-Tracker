import { NextResponse } from "next/server";
import { getScopedSession } from "@/lib/auth-scope";

import { isChatConfigured, resolveModelId } from "@/lib/ai/client";

export const runtime = "nodejs";

// Which providers are usable, for the model picker's key-status line. Advisory
// only — POST /api/chat still returns its own 503 when the key is missing.
//
// Auth-gated so an anonymous caller cannot probe whether this deployment has a
// key, and deliberately says nothing about the key itself beyond yes/no.
export async function GET(req: Request) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    {
      // Groq's status, under the name installed Android apps already read.
      configured: isChatConfigured(),
      defaultModel: resolveModelId(),
      providers: { groq: isChatConfigured("groq"), gemini: isChatConfigured("gemini") },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
