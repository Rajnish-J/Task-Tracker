import { NextResponse } from "next/server";
import { userCipher } from "@/lib/security/cipher";
import { desc, eq } from "drizzle-orm";

import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { conversations } from "@/lib/db/schema";

export const runtime = "nodejs";

// List the signed-in user's conversations, newest activity first.
export async function GET(req: Request) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
    .limit(50);

  const cipher = await userCipher(session.user.id);
  return NextResponse.json({
    conversations: rows.map(({ titleEnc, ...row }) => ({
      ...row,
      title: cipher.openText("Conversation", "title", titleEnc, row.title) ?? row.title,
    })),
  });
}
