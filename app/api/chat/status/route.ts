import { NextResponse } from "next/server";

import { isChatConfigured, resolveModelId } from "@/lib/ai/client";
import { auth } from "@/lib/auth";

export const runtime = "nodejs";

// Whether chat is usable, for the model picker's key-status line. Advisory
// only — POST /api/chat still returns its own 503 when the key is missing.
//
// Auth-gated so an anonymous caller cannot probe whether this deployment has a
// key, and deliberately says nothing about the key itself beyond yes/no.
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  return NextResponse.json(
    { configured: isChatConfigured(), defaultModel: resolveModelId() },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
