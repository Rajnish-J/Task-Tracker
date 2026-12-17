// One-time, data-preserving repair for the chat tables' missing foreign keys.
//
// Conversation and ChatMessage were created without their FK constraints — the
// declarations exist in drizzle/0000_late_black_tom.sql and lib/db/schema.ts but
// never reached the database (verified: every other table has its FKs, these two
// had zero). Two consequences, both real:
//   * DELETE /api/chat/conversations/[id] removes only the Conversation row and
//     relies on the cascade to drop its messages — so every deleted chat was
//     leaking its ChatMessage rows.
//   * Deleting a user left their conversations behind.
//
// Orphan cleanup has to run BEFORE the constraints, or ADD CONSTRAINT fails on
// the existing bad rows. Those two statements delete data, so the counts are
// printed first and the script waits for confirmation unless --yes is passed.
//
// Idempotent: safe to re-run. `npm run db:push` reaches the same end state on a
// fresh database; this script is the data-preserving path.
// Run with:  node --env-file=.env scripts/apply-chat-fks.mjs
import { createInterface } from "node:readline/promises";
import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });

// Report exactly what the cleanup would remove before removing anything.
const { rows: preview } = await pool.query(`
  SELECT
    (SELECT COUNT(*) FROM "ChatMessage" m
       WHERE NOT EXISTS (SELECT 1 FROM "Conversation" c WHERE c.id = m."conversationId")
    )::int AS orphan_messages,
    (SELECT COUNT(*) FROM "Conversation" c
       WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u.id = c."userId")
    )::int AS orphan_conversations
`);
const { orphan_messages: orphanMessages, orphan_conversations: orphanConversations } =
  preview[0];

console.log("Orphaned rows that must be removed before the constraints can apply:");
console.log(`  Conversation rows with no owning user : ${orphanConversations}`);
console.log(`  ChatMessage rows with no conversation : ${orphanMessages}`);

if (orphanConversations + orphanMessages > 0 && !process.argv.includes("--yes")) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question("Delete these rows and add the constraints? (yes/no) ");
  rl.close();
  if (answer.trim().toLowerCase() !== "yes") {
    console.log("Aborted — nothing was changed.");
    await pool.end();
    process.exit(0);
  }
}

// Each entry is [label, sql]. Statements are individually try/caught so
// "already exists" on a re-run is logged and skipped rather than aborting.
const statements = [
  [
    "delete orphaned ChatMessage rows",
    `DELETE FROM "ChatMessage" m
       WHERE NOT EXISTS (SELECT 1 FROM "Conversation" c WHERE c.id = m."conversationId");`,
  ],
  [
    "delete orphaned Conversation rows",
    `DELETE FROM "Conversation" c
       WHERE NOT EXISTS (SELECT 1 FROM "user" u WHERE u.id = c."userId");`,
  ],
  [
    "add Conversation.userId FK",
    `ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_userId_user_id_fk"
       FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE cascade;`,
  ],
  [
    "add ChatMessage.conversationId FK",
    `ALTER TABLE "ChatMessage" ADD CONSTRAINT "ChatMessage_conversationId_Conversation_id_fk"
       FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE cascade;`,
  ],
];

for (const [label, sql] of statements) {
  try {
    const result = await pool.query(sql);
    const removed =
      sql.trimStart().startsWith("DELETE") && typeof result.rowCount === "number"
        ? ` (${result.rowCount} row(s))`
        : "";
    console.log(`OK   ${label}${removed}`);
  } catch (err) {
    const msg = String(err?.message ?? err);
    if (/already exists|duplicate/i.test(msg)) {
      console.log(`SKIP ${label} (already applied)`);
    } else {
      console.error(`FAIL ${label}: ${msg}`);
      throw err;
    }
  }
}

await pool.end();
console.log("Done.");
