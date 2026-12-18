// AND-SEC-08 (HITL): drops the plaintext columns of every protected value.
// IRREVERSIBLE for the database it runs on: do it only after the runbook in
// spec/security-key-runbook.md ("Cutover") steps 1-3.
//
//   npm run db:encrypt:cutover                 prints the statements (dry run)
//   npm run db:encrypt:cutover -- --confirm    applies them, one transaction
//
// Refuses to run unless every protected row has ciphertext for its plaintext.
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { cutoverStatements } from "../lib/security/cutover";
import { PROTECTED } from "../lib/security/protected-columns";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

async function main() {
  const statements = cutoverStatements();
  if (!process.argv.includes("--confirm")) {
    console.log("-- Dry run. Re-run with --confirm to apply.\n" + statements.join("\n"));
    return;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
  try {
    for (const c of PROTECTED) {
      const has = await pool.query(
        `SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
        [c.table, c.plain],
      );
      if (!has.rowCount) continue; // already dropped
      const { rows } = await pool.query(
        `SELECT count(*)::int AS n FROM "${c.table}" WHERE "${c.plain}" IS NOT NULL AND "${c.enc}" IS NULL`,
      );
      if (rows[0].n > 0) {
        throw new Error(`${c.table}.${c.plain}: ${rows[0].n} row(s) have no ciphertext. Run db:encrypt:backfill and db:encrypt:verify first.`);
      }
    }
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      for (const statement of statements) await client.query(statement);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
    console.log(`Dropped plaintext columns (${statements.length} statements). Record today's date in ISSUES.md.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
