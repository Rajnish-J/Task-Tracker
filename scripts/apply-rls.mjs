// Applies (or, with --down, rolls back) row-level security (AND-ACL-03).
//   0017_row_level_security.sql  policies on every user-owned table
// Idempotent: policies are dropped and recreated, so a re-run is safe.

// Run with:  npm run db:rls   (npm run db:rls:down to roll back). Needs DATABASE_URL_ADMIN.
//
// Rollback is drizzle/rls/0017_row_level_security_down.sql.
import { readFile } from "node:fs/promises";

import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const MIGRATIONS = [new URL(process.argv.includes("--down") ? "../drizzle/rls/0017_row_level_security_down.sql" : "../drizzle/0017_row_level_security.sql", import.meta.url)];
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
