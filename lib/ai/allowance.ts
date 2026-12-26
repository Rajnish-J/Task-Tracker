import { sql } from "drizzle-orm";

import type { Tokens } from "@/lib/ai/turn-recorder";
import type { Executor } from "@/lib/ai/turn-store";
import type { UserTx } from "@/lib/db";
import { chatTokenUsage, chatUsage } from "@/lib/db/schema";

// A daily allowance per user (CHAT-LIMIT-04). Every reply is counted; the limit
// applies only where CHAT_DAILY_LIMIT is set to a number above zero.

export const dailyLimit = () => Math.max(0, Math.floor(Number(process.env.CHAT_DAILY_LIMIT) || 0));

export const usageDay = (now = new Date()) => now.toISOString().slice(0, 10);

export const resetsAt = (now = new Date()) =>
  new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));

// Counts this reply and returns the day's total. Run it in the transaction that
// opens the reply, so that a refused request is not counted.
export async function countReply(tx: UserTx, userId: string, now = new Date()) {
  const [row] = await tx
    .insert(chatUsage)
    .values({ userId, day: usageDay(now), replies: 1 })
    .onConflictDoUpdate({
      target: [chatUsage.userId, chatUsage.day],
      set: { replies: sql`${chatUsage.replies} + 1` },
    })
    .returning({ replies: chatUsage.replies });
  return row.replies;
}

// Adds a reply's tokens to the day's totals (CHAT-LIMIT-03).
export async function addTokens(
  tx: Executor,
  userId: string,
  byModel: ReadonlyMap<string, Tokens>,
  now = new Date(),
) {
  if (!byModel.size) return;
  const day = usageDay(now);
  const add = (name: "replies" | keyof Tokens) =>
    sql`${chatTokenUsage[name]} + ${sql.raw(`excluded."${name}"`)}`;
  await tx
    .insert(chatTokenUsage)
    .values([...byModel].map(([model, tokens]) => ({ userId, day, model, replies: 1, ...tokens })))
    .onConflictDoUpdate({
      target: [chatTokenUsage.userId, chatTokenUsage.day, chatTokenUsage.model],
      set: {
        replies: add("replies"),
        inputTokens: add("inputTokens"),
        cachedInputTokens: add("cachedInputTokens"),
        outputTokens: add("outputTokens"),
      },
    });
}

// What is left, once it is little enough to be worth saying.
export function runningLow(used: number, limit: number, now = new Date()) {
  const remaining = limit - used;
  if (!limit || remaining > Math.max(3, Math.floor(limit / 10))) return null;
  return { remaining: Math.max(0, remaining), resetsAt: resetsAt(now).toISOString() };
}

export function usedUpMessage(limit: number, now = new Date()) {
  const minutes = Math.ceil((resetsAt(now).getTime() - now.getTime()) / 60_000);
  const wait = minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
  return `You have used today's ${limit} messages. The allowance resets in ${wait}, at midnight UTC.`;
}
