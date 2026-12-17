// Data-preserving apply of the finance module schema (finance spec 1, FT-DB-07).
// Runs every statement of the finance migration individually, in order, so the
// generated migration stays the single source of truth:
//   0010_finance_module.sql   the nine Finance* tables, their checks, FKs and indexes
// Additive only: no existing table is altered, so users/tasks/health rows are untouched.
// Idempotent: "already exists" on a re-run is logged as SKIP, not a failure.
// `npm run db:push` reaches the same tables on a fresh database; this script is
// the data-preserving path.
// Run with:  npm run db:finance   (node --env-file=.env scripts/apply-finance-schema.mjs)
//
// Rollback (drop in dependency order):
//   DROP TABLE IF EXISTS "FinanceRecurringOccurrence", "FinanceTransaction",
//     "FinanceRecurringRule", "FinanceBudget", "FinanceCategoryMapping",
//     "FinanceImportBatch", "FinanceSettings", "FinanceCategory", "FinanceAccount";
import { readFile } from "node:fs/promises";

import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const MIGRATIONS = [new URL("../drizzle/0010_finance_module.sql", import.meta.url)];

// Postgres SQLSTATEs meaning "this object is already there":
// 42P07 duplicate_table, 42710 duplicate_object (constraints), 42701 duplicate_column.
const ALREADY_EXISTS = new Set(["42P07", "42710", "42P06", "42723", "42701"]);

function label(statement) {
  const firstLine = statement.split("\n")[0];
  return firstLine.length > 100 ? `${firstLine.slice(0, 97)}...` : firstLine;
}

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
    try {
      await pool.query(statement);
      console.log(`OK   ${label(statement)}`);
    } catch (err) {
      const code = err?.code;
      const msg = String(err?.message ?? err);
      if (ALREADY_EXISTS.has(code) || /already exists/i.test(msg)) {
        console.log(`SKIP ${label(statement)} (already applied)`);
      } else {
        console.error(`FAIL ${label(statement)}: ${msg}`);
        throw err;
      }
    }
  }
} finally {
  await pool.end();
}

console.log("Done.");
