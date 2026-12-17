// Data-preserving apply of the encrypted columns (AND-SEC-02).
//   0015_encrypted_columns.sql   an "Enc" text column beside each protected column
// Additive only: no existing table is altered. Idempotent: "already exists" on
// a re-run is logged as SKIP, not a failure.
// Run with:  npm run db:encrypted-columns   (node --env-file=.env scripts/apply-encrypted-columns-schema.mjs)
//
// Rollback:  drop the added "...Enc", nameBlind and importFingerprintBlind columns.
import { readFile } from "node:fs/promises";

import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const MIGRATIONS = [
  new URL("../drizzle/0015_encrypted_columns.sql", import.meta.url),
  new URL("../drizzle/0016_chat_text_enc.sql", import.meta.url),
];
const ALREADY_EXISTS = new Set(["42P07", "42710", "42P06", "42723", "42701"]);

const statements = [];
for (const migration of MIGRATIONS) {
  const raw = await readFile(migration, "utf8");
  statements.push(
    ...raw
      .split("--> statement-breakpoint")
      .map((chunk) =>
        chunk
          .split("\n")
          .filter((line) => !line.trimStart().startsWith("--"))
          .join("\n")
          .trim(),
      )
      .filter(Boolean),
  );
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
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
