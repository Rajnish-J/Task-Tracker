// Applies (or, with --down, rolls back) chat usage (CHAT-LIMIT-03 and 04).
//   0020_chat_usage.sql       cached tokens and backup model on ChatTurn
//   0021_chat_allowance.sql   ChatUsage and its row-level security
//   0022_chat_tokens.sql      ChatTokenUsage, and timings on ChatTurn
// Additive only, and idempotent: "already exists" on a re-run is logged as SKIP.
// Needs 0018. The policies call app_uid(), so it is created here too, for a
// database where row-level security (0017, npm run db:rls) is not applied yet.
// Run with:  npm run db:chat-usage   (db:chat-usage:down to roll back)
import { readFile } from "node:fs/promises";

import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const down = process.argv.includes("--down");
const files = down
  ? ["../drizzle/rls/0022_chat_tokens_down.sql", "../drizzle/rls/0021_chat_allowance_down.sql", "../drizzle/rls/0020_chat_usage_down.sql"]
  : ["../drizzle/0020_chat_usage.sql", "../drizzle/0021_chat_allowance.sql", "../drizzle/0022_chat_tokens.sql"];
const ALREADY_EXISTS = new Set(["42P07", "42710", "42P06", "42723", "42701"]);

const read = (file) => readFile(new URL(file, import.meta.url), "utf8");
const parts = await Promise.all(files.map(read));
if (!down) {
  // CREATE OR REPLACE, so it is safe whether or not 0017 has run.
  const appUid = (await read("../drizzle/0017_row_level_security.sql"))
    .split("--> statement-breakpoint")
    .find((chunk) => chunk.includes("FUNCTION app_uid()"));
  if (!appUid) throw new Error("app_uid() was not found in 0017_row_level_security.sql");
  parts.unshift(appUid);
}
const raw = parts.join("\n--> statement-breakpoint\n");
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
