import { NextResponse } from "next/server";
import { getScopedSession } from "@/lib/auth-scope";
import { userCipher } from "@/lib/security/cipher";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";

import { listApprovals } from "@/lib/ai/approvals";
import type { ApprovalView, ReplyPart } from "@/lib/ai/chat-types";
import { storedParts, storedToolCalls, storedToolResults } from "@/lib/ai/history";
import { providerForModel } from "@/lib/ai/client";
import { resultLimit } from "@/lib/ai/limits";
import { errorMessage } from "@/lib/ai/stream-error";
import { clipArgs } from "@/lib/ai/tool-catalog";
import { expireStaleTurns, listTurns } from "@/lib/ai/turn-store";
import { db } from "@/lib/db";
import { chatMessages, conversations } from "@/lib/db/schema";

export const runtime = "nodejs";

type RouteContext = { params: Promise<{ conversationId: string }> };

async function findOwnedConversation(conversationId: string, uid: string) {
  return db.query.conversations.findFirst({
    where: and(eq(conversations.id, conversationId), eq(conversations.userId, uid)),
    columns: { id: true, title: true, titleEnc: true, updatedAt: true },
  });
}

// A conversation's messages in a render-friendly shape. Rows that contain only
// tool results are folded away — their tool activity is derived from the
// preceding assistant row’s tool calls instead.
export async function GET(req: Request, context: RouteContext) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { conversationId } = await context.params;
  const conversation = await findOwnedConversation(conversationId, session.user.id);
  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  await expireStaleTurns(conversationId);
  const turns = new Map((await listTurns(conversationId)).map((turn) => [turn.id, turn]));
  // Older apps label every card "Delete", so they are not given the others.
  const everyCard = new URL(req.url).searchParams.get("cards") === "all";
  const approvals = new Map(
    (await listApprovals(session.user.id, conversationId))
      .filter((approval) => everyCard || !approval.action)
      .map((approval) => [approval.id, approval]),
  );
  const stored = await db
    .select({
      id: chatMessages.id,
      role: chatMessages.role,
      content: chatMessages.content,
      contentEnc: chatMessages.contentEnc,
      text: chatMessages.text,
      textEnc: chatMessages.textEnc,
      turnId: chatMessages.turnId,
    })
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(asc(chatMessages.idx));
  const cipher = await userCipher(session.user.id);
  const rows = stored.map((row) => ({
    id: row.id,
    role: row.role,
    turnId: row.turnId,
    content: cipher.openJson("ChatMessage", "content", row.contentEnc, row.content) ?? row.content,
    text: cipher.openText("ChatMessage", "text", row.textEnc, row.text),
  }));

  type RenderToolCall = {
    id: string;
    name: string;
    args: Record<string, unknown>;
    argsTruncated: boolean;
    result: string | null;
    resultTruncated: boolean;
    state: "running" | "ok" | "error";
    durationMs: number | null;
    approval?: ApprovalView;
  };

  type RenderMessage = {
    id: string;
    role: "user" | "assistant";
    text: string;
    toolCalls: RenderToolCall[];
    parts?: ReplyPart[];
    unanswered?: boolean;
    status?: "running" | "stopped" | "failed";
    error?: string;
    turnId?: string;
    answeredBy?: string;
  };

  // One assistant turn spans several stored rows (a tool-call row per step, the
  // row holding their results, and the closing text row). Merge consecutive
  // assistant rows into a single bubble so a replayed conversation looks exactly
  // like the live stream, which appends every call to one in-flight message.
  //
  // Results are resolved in the same forward pass, keyed by tool call id, and
  // the map holds references to objects already pushed into `messages` — so a
  // result arriving rows later still lands on the right call. The pass is
  // deliberately role-agnostic: pre-migration Anthropic rows stored tool results
  // under the `user` role (see lib/ai/history.ts), so checking for role "tool"
  // would silently drop every legacy result.
  const messages: RenderMessage[] = [];
  const pending = new Map<string, RenderToolCall>();

  for (const row of rows) {
    for (const result of storedToolResults(row.content)) {
      const call = pending.get(result.id);
      // Orphaned result: the call was trimmed off the head, or the stream was
      // aborted between the two rows.
      if (!call) continue;
      // As much as the live stream shows.
      const limit = resultLimit(call.name);
      call.result = result.text.slice(0, limit);
      call.resultTruncated = result.text.length > limit;
      call.state = result.isError ? "error" : "ok";
      call.durationMs = result.durationMs;
      if (result.approvalId) call.approval = approvals.get(result.approvalId);
      pending.delete(result.id);
    }

    const calls = storedToolCalls(row.content);
    const text = row.text ?? "";

    // Rows that only carried tool results contribute no bubble of their own,
    // and so do assistant rows with neither text nor tool calls (reasoning-only).
    if (!text && calls.length === 0) continue;
    if (row.role === "user" && !text) continue;

    const toolCalls: RenderToolCall[] = calls.map((call) => {
      const { args, truncated } = clipArgs(call.args);
      const view: RenderToolCall = {
        id: call.id,
        name: call.name,
        args,
        argsTruncated: truncated,
        result: null,
        resultTruncated: false,
        // Optimistic: corrected when this call's result row is reached. A call
        // whose result never arrives stays "ok" with no result, which is what
        // the UI showed for replayed conversations before results existed.
        state: "ok",
        durationMs: null,
      };
      pending.set(call.id, view);
      return view;
    });

    const parts = row.role === "assistant" ? storedParts(row.content, text) : undefined;

    const previous = messages[messages.length - 1];
    if (row.role === "assistant" && previous?.role === "assistant") {
      // push preserves object identity, so `pending` still points at these.
      previous.turnId = row.turnId ?? previous.turnId;
      previous.toolCalls.push(...toolCalls);
      previous.parts?.push(...(parts ?? []));
      previous.text = [previous.text, text].filter(Boolean).join("\n\n");
      continue;
    }

    messages.push({
      id: row.id,
      role: row.role as "user" | "assistant",
      text,
      toolCalls,
      parts,
      turnId: row.turnId ?? undefined,
    });
  }

  messages.forEach((message, index) => {
    const replied = messages[index + 1]?.role === "assistant";
    const running = message.turnId && turns.get(message.turnId)?.status === "running";
    if (message.role === "user" && !replied && !running) message.unanswered = true;

    // A turn's outcome goes on its reply, or on the question if there is none.
    const turn = message.turnId ? turns.get(message.turnId) : undefined;
    // Kept on the question, so a client that lost the connection can tell
    // whether its message arrived.
    if (message.role !== "user") delete message.turnId;
    if (!turn || (message.role === "user" && replied)) return;
    if (turn.status !== "done") message.status = turn.status;
    const model = turn.backupModel ?? turn.model;
    if (message.role !== "user" && turn.backupModel) message.answeredBy = turn.backupModel;
    if (turn.errorCode) message.error = errorMessage(turn.errorCode, providerForModel(model));
  });

  return NextResponse.json({
    conversation: {
      id: conversation.id,
      title: cipher.openText("Conversation", "title", conversation.titleEnc, conversation.title) ?? conversation.title,
    },
    messages,
    // A reply still being written, possibly by a page that has since closed.
    activeTurnId: [...turns.values()].find((turn) => turn.status === "running")?.id ?? null,
  });
}

// Delete a conversation. Its messages go with it via
// ChatMessage_conversationId_Conversation_id_fk (ON DELETE cascade) — restored
// by scripts/apply-chat-fks.mjs, which the live database was missing.
export async function DELETE(req: Request, context: RouteContext) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { conversationId } = await context.params;
  const conversation = await findOwnedConversation(conversationId, session.user.id);
  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  await db.delete(conversations).where(eq(conversations.id, conversationId));
  return NextResponse.json({ ok: true });
}

const renameSchema = z.object({ title: z.string().trim().min(1).max(120) });

// Rename a conversation. Titles are auto-derived from the first message
// (lib/ai/title.ts); this is the manual override from the sidebar row menu.
export async function PATCH(req: Request, context: RouteContext) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { conversationId } = await context.params;
  const conversation = await findOwnedConversation(conversationId, session.user.id);
  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  let title: string;
  try {
    ({ title } = renameSchema.parse(await req.json()));
  } catch {
    return NextResponse.json({ error: "Title must be 1-120 characters." }, { status: 400 });
  }

  // updatedAt drives the sidebar ordering, so a rename must not reshuffle the
  // list — set it back to what it was ($onUpdate would otherwise bump it).
  await db
    .update(conversations)
    .set({
      title,
      titleEnc: (await userCipher(session.user.id)).text("Conversation", "title", title),
      updatedAt: conversation.updatedAt,
    })
    .where(eq(conversations.id, conversationId));

  return NextResponse.json({ ok: true, title });
}
