import { NextResponse } from "next/server";

import { findTurn, requestStop } from "@/lib/ai/turn-store";
import { getScopedSession } from "@/lib/auth-scope";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ turnId: string }> };

// The Stop button. Leaving the page does not stop a reply; this does. The reply
// notices within a second or so, saves what it has and ends.
export async function POST(req: Request, context: RouteContext) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { turnId } = await context.params;
  if (!(await findTurn(session.user.id, turnId))) {
    return NextResponse.json({ error: "Reply not found" }, { status: 404 });
  }

  await requestStop(turnId);
  return NextResponse.json({ ok: true });
}
