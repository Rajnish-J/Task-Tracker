import { NextResponse } from "next/server";
import { getScopedSession } from "@/lib/auth-scope";
import { userCipher } from "@/lib/security/cipher";
import { desc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { conversations } from "@/lib/db/schema";

export const runtime = "nodejs";

// The /chats page shows up to this many; the Android app asks for the same.
const MAX_LIMIT = 500;

// List the signed-in user's conversations, newest activity first. `?limit=`
// raises the default of 50.
export async function GET(req: Request) {
  const session = await getScopedSession(req.headers);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const asked = Math.trunc(Number(new URL(req.url).searchParams.get("limit")));
  const limit = asked > 0 ? Math.min(asked, MAX_LIMIT) : 50;

  const rows = await db
    .select({
      id: conversations.id,
      title: conversations.title,
      titleEnc: conversations.titleEnc,
      updatedAt: conversations.updatedAt,
    })
    .from(conversations)
    .where(eq(conversations.userId, session.user.id))
    .orderBy(desc(conversations.updatedAt))
    .limit(limit);

  const cipher = await userCipher(session.user.id);
  return NextResponse.json({
    conversations: rows.map(({ titleEnc, ...row }) => ({
      ...row,
      title: cipher.openText("Conversation", "title", titleEnc, row.title) ?? row.title,
    })),
  });
}
