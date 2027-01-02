// Applies (or, with --down, rolls back) the encrypted request of a chat approval
// (CHAT-TRACK-04).
//   0023_chat_approval_args.sql   ChatApproval.argsEnc
// Additive only, and idempotent: "already exists" on a re-run is logged as SKIP.
// Needs 0019. Apply it before releasing the code that reads the column.
// Run with:  npm run db:chat-approval-args   (db:chat-approval-args:down to roll back)
import { readFile } from "node:fs/promises";

import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const file = process.argv.includes("--down")
  ? "../drizzle/rls/0023_chat_approval_args_down.sql"
  : "../drizzle/0023_chat_approval_args.sql";
const ALREADY_EXISTS = new Set(["42P07", "42710", "42P06", "42723", "42701"]);

const raw = await readFile(new URL(file, import.meta.url), "utf8");
const statements = raw
  .split("--> statement-breakpoint")
  .map((chunk) =>
    chunk
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n")
      .trim(),
  )
  .filter(Boolean);

const url = process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL;
// The local stand-in for Neon's proxy, as in lib/db/index.ts.
if (url && new URL(url).hostname === "db.localtest.me") {
  neonConfig.poolQueryViaFetch = false;
  neonConfig.wsProxy = (host) => `${host}:4444/v2`;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineTLS = false;
  neonConfig.pipelineConnect = false;
}

const pool = new Pool({ connectionString: url });
try {
  for (const statement of statements) {
    const label = statement.split("\n")[0];
    try {
      await pool.query(statement);
      console.log(`OK   ${label}`);
    } catch (err) {
      const msg = String(err?.message ?? err);
      if (ALREADY_EXISTS.has(err?.code) || /already exists/i.test(msg)) {
        console.log(`SKIP ${label} (already applied)`);
      } else {
        console.error(`FAIL ${label}: ${msg}`);
        throw err;
      }
    }
  }
} finally {
  await pool.end();
}

console.log("Done.");
