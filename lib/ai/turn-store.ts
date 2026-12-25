import { desc, eq } from "drizzle-orm";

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
  inputTokens?: number;
  outputTokens?: number;
};

export async function finishTurn(turnId: string, end: TurnEnd) {
  await db
    .update(chatTurns)
    .set({ ...end, endedAt: new Date() })
    .where(eq(chatTurns.id, turnId));
}
