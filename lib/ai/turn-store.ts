import { and, eq, isNotNull, sql } from "drizzle-orm";

import type { ReplyTimes } from "@/lib/ai/reply-timing";
import { db, type UserTx } from "@/lib/db";
import { chatMessages, chatTurns, conversations } from "@/lib/db/schema";
import { uniqueViolation } from "@/lib/db/unique-violation";
import { userCipher } from "@/lib/security/cipher";
import { MESSAGE } from "@/lib/security/task-tree";

// The database side of a chat turn. Callers check that the signed-in user owns
// the conversation; row-level security checks it again.

// The pool, or a transaction the caller has open.
export type Executor = typeof db | UserTx;

export type NewMessage = { role: string; content: unknown; text: string | null };

// Messages are stored encrypted beside the plaintext columns (AND-SEC-06),
// under the signed-in user's key. All of them go in one insert, numbered after
// the chat's last message by the same statement.
export async function saveMessages(
  uid: string,
  conversationId: string,
  // Null for a message that answers no request, such as an approval's outcome.
  turnId: string | null,
  messages: NewMessage[],
  tx: Executor = db,
): Promise<string[]> {
  if (!messages.length) return [];
  const cipher = await userCipher(uid);
  const last = sql`(select coalesce(max(${chatMessages.idx}), -1) from ${chatMessages} where ${chatMessages.conversationId} = ${conversationId})`;
  const values = messages.map(({ role, content, text }, at) => ({
    conversationId,
    turnId,
    role,
    content,
    contentEnc: cipher.json(MESSAGE, "content", content),
    text,
    textEnc: cipher.text(MESSAGE, "text", text),
    idx: sql`${last} + ${at + 1}`,
  }));
  for (let attempt = 1; ; attempt += 1) {
    try {
      const rows = await tx.insert(chatMessages).values(values).returning({ id: chatMessages.id });
      return rows.map((row) => row.id);
    } catch (error) {
      // Another writer took these numbers first; take the next ones. A caller's
      // transaction is over after an error, so it is left to the caller.
      const taken = uniqueViolation(error) === "ChatMessage_conversationId_idx_key";
      if (tx !== db || attempt >= 5 || !taken) throw error;
    }
  }
}

export async function saveMessage(
  uid: string,
  conversationId: string,
  turnId: string | null,
  role: string,
  content: unknown,
  text: string | null,
): Promise<string> {
  const [id] = await saveMessages(uid, conversationId, turnId, [{ role, content, text }]);
  return id;
}

// A turn of the user's, by the id their client gave it.
export async function findTurn(uid: string, turnId: string) {
  const [turn] = await db
    .select({
      id: chatTurns.id,
      conversationId: chatTurns.conversationId,
      status: chatTurns.status,
      model: chatTurns.model,
    })
    .from(chatTurns)
    .innerJoin(conversations, eq(conversations.id, chatTurns.conversationId))
    .where(and(eq(chatTurns.id, turnId), eq(conversations.userId, uid)));
  return turn;
}

export type StartedTurn =
  | { id: string }
  // This id has been used: the request is a repeat (or the id is not theirs).
  | { conflict: "used" }
  // The chat already has a reply running.
  | { conflict: "busy" };

// Each id is accepted once, and a chat runs one reply at a time. The database
// enforces both, so two requests arriving together cannot both get through.
export async function startTurn(
  conversationId: string,
  model: string,
  id?: string,
  tx: Executor = db,
): Promise<StartedTurn> {
  try {
    const [turn] = await tx
      .insert(chatTurns)
      .values({ id, conversationId, model })
      .returning({ id: chatTurns.id });
    return { id: turn.id };
  } catch (error) {
    const constraint = uniqueViolation(error);
    if (constraint === "ChatTurn_pkey") return { conflict: "used" };
    if (constraint === "ChatTurn_one_running_idx") return { conflict: "busy" };
    throw error;
  }
}

export type TurnEnd = {
  status: "done" | "stopped" | "failed";
  errorCode?: string | null;
  inputTokens?: number;
  cachedInputTokens?: number;
  outputTokens?: number;
  backupModel?: string | null;
  timing?: ReplyTimes;
};

export async function finishTurn(turnId: string, end: TurnEnd) {
  await db
    .update(chatTurns)
    .set({ ...end, endedAt: new Date() })
    .where(eq(chatTurns.id, turnId));
}

// How long a reply may take (maxDuration on the chat route), plus a margin.
const STALE_AFTER_SECONDS = 150;

// A turn still "running" after that lost its server: a crash or a timeout.
export async function expireStaleTurns(conversationId: string, tx: Executor = db) {
  await tx
    .update(chatTurns)
    .set({ status: "failed", errorCode: "interrupted", endedAt: new Date() })
    .where(
      and(
        eq(chatTurns.conversationId, conversationId),
        eq(chatTurns.status, "running"),
        // Compared on the database's clock, which also set startedAt.
        sql`${chatTurns.startedAt} < now() - make_interval(secs => ${STALE_AFTER_SECONDS})`,
      ),
    );
}

export async function listTurns(conversationId: string) {
  return db
    .select({
      id: chatTurns.id,
      status: chatTurns.status,
      errorCode: chatTurns.errorCode,
      model: chatTurns.model,
      backupModel: chatTurns.backupModel,
    })
    .from(chatTurns)
    .where(eq(chatTurns.conversationId, conversationId));
}

export async function requestStop(turnId: string) {
  await db
    .update(chatTurns)
    .set({ stopRequestedAt: new Date() })
    .where(and(eq(chatTurns.id, turnId), eq(chatTurns.status, "running")));
}

export async function isStopRequested(turnId: string) {
  const [turn] = await db
    .select({ at: chatTurns.stopRequestedAt })
    .from(chatTurns)
    .where(eq(chatTurns.id, turnId));
  return Boolean(turn?.at);
}

// A reply that was asked to stop may still be saving what it had. A new message
// waits for it, so the history stays in order, and takes over if it never ends.
export async function releaseStoppedTurn(conversationId: string) {
  const stopping = and(
    eq(chatTurns.conversationId, conversationId),
    eq(chatTurns.status, "running"),
    isNotNull(chatTurns.stopRequestedAt),
  );
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const [turn] = await db.select({ id: chatTurns.id }).from(chatTurns).where(stopping);
    if (!turn) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  await db.update(chatTurns).set({ status: "stopped", endedAt: new Date() }).where(stopping);
}
