import { NextResponse } from "next/server";
import { z } from "zod";

import { decideApproval, findApproval } from "@/lib/ai/approvals";
import { expireStaleTurns, listTurns, saveMessage } from "@/lib/ai/turn-store";
import { getScopedSession } from "@/lib/auth-scope";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ approvalId: string }> };

const bodySchema = z.object({ decision: z.enum(["approve", "cancel"]) });

// The buttons of a change that waits for the user (CHAT-SAFE-01).
export async function POST(req: Request, context: RouteContext) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const uid = session.user.id;
  const { approvalId } = await context.params;
  const row = await findApproval(uid, approvalId);
  if (!row) {
    return NextResponse.json({ error: "Nothing to approve" }, { status: 404 });
  }

  // While a reply is still being written, its messages are not all saved yet and
  // this answer would land among them.
  await expireStaleTurns(row.conversationId);
  const turns = await listTurns(row.conversationId);
  if (turns.some((turn) => turn.status === "running")) {
    return NextResponse.json({ error: "Wait for the reply to finish." }, { status: 409 });
  }

  const outcome = await decideApproval(uid, row, body.data.decision);
  if (!outcome) {
    return NextResponse.json(
      { error: "This request was already answered or has expired." },
      { status: 409 },
    );
  }

  // Saved as part of the chat, so it is there after a refresh and the model
  // knows what happened.
  const id = await saveMessage(
    uid,
    row.conversationId,
    null,
    "assistant",
    [{ type: "text", text: outcome.text }],
    outcome.text,
  );
  return NextResponse.json({
    approval: outcome.approval,
    message: { id, text: outcome.text },
    changed: outcome.changed,
  });
}
