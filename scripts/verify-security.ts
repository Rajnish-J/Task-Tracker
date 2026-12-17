// AND-SEC-09: fails if any protected column holds a value without the enc1: prefix.
// Run with:  npm run db:security:verify
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { ENVELOPE_PREFIX } from "../lib/security/crypto";
import { PROTECTED_COLUMNS } from "../lib/security/protected-columns";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
  let failed = 0;
  try {
    for (const { table, column } of PROTECTED_COLUMNS) {
      const { rows } = await pool.query(
        `SELECT count(*)::int AS n FROM "${table}" WHERE "${column}" IS NOT NULL AND "${column}" NOT LIKE $1`,
        [`${ENVELOPE_PREFIX}%`],
      );
      const n = rows[0].n as number;
      console.log(`${n === 0 ? "OK  " : "FAIL"} ${table}.${column}${n ? ` · ${n} value(s) without ${ENVELOPE_PREFIX}` : ""}`);
      if (n) failed++;
    }
    console.log(`${PROTECTED_COLUMNS.length} protected column(s) scanned, ${failed} failing`);
  } finally {
    await pool.end();
  }
  process.exitCode = failed ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
