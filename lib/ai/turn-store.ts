import { and, desc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { chatMessages, chatTurns } from "@/lib/db/schema";
import { userCipher } from "@/lib/security/cipher";
import { MESSAGE } from "@/lib/security/task-tree";

// The database side of a chat turn. Callers check that the signed-in user owns
// the conversation; row-level security checks it again.

async function nextIdx(conversationId: string) {
  const [last] = await db
    .select({ idx: chatMessages.idx })
    .from(chatMessages)
    .where(eq(chatMessages.conversationId, conversationId))
    .orderBy(desc(chatMessages.idx))
    .limit(1);
  return (last?.idx ?? -1) + 1;
}

// Messages are stored encrypted beside the plaintext columns (AND-SEC-06),
// under the signed-in user's key.
export async function saveMessage(
  uid: string,
  conversationId: string,
  turnId: string,
  role: string,
  content: unknown,
  text: string | null,
) {
  const cipher = await userCipher(uid);
  await db.insert(chatMessages).values({
    conversationId,
    turnId,
    idx: await nextIdx(conversationId),
    role,
    content,
    contentEnc: cipher.json(MESSAGE, "content", content),
    text,
    textEnc: cipher.text(MESSAGE, "text", text),
  });
}

export async function startTurn(conversationId: string, model: string) {
  const [turn] = await db
    .insert(chatTurns)
    .values({ conversationId, model })
    .returning({ id: chatTurns.id });
  return turn.id;
}

export type TurnEnd = {
  status: "done" | "stopped" | "failed";
  errorCode?: string | null;
  inputTokens?: number;
  outputTokens?: number;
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
export async function expireStaleTurns(conversationId: string) {
  await db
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
    })
    .from(chatTurns)
    .where(eq(chatTurns.conversationId, conversationId));
}

// The turns among `turnIds` that were cut short.
export async function unfinishedTurns(turnIds: string[]) {
  if (!turnIds.length) return new Map<string, "stopped" | "failed">();
  const rows = await db
    .select({ id: chatTurns.id, status: chatTurns.status })
    .from(chatTurns)
    .where(and(inArray(chatTurns.id, turnIds), inArray(chatTurns.status, ["stopped", "failed"])));
  return new Map(rows.map((row) => [row.id, row.status as "stopped" | "failed"]));
}
