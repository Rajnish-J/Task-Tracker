// AND-SEC-02: encrypt existing rows into the "...Enc" columns, per owner, in
// resumable batches. Idempotent: only rows whose Enc column is still NULL are
// touched, so a re-run (or a crash halfway) just continues.
// Run with:  npm run db:encrypt:backfill
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { blindIndex, encryptField, type OwnerType } from "../lib/security/crypto";
import { PROTECTED, aad } from "../lib/security/protected-columns";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const BATCH = 500;

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
  let total = 0;
  try {
    for (const c of PROTECTED) {
      let done = 0;
      for (;;) {
        // Blind columns are filled with the same pass, so key on the Enc column only.
        const { rows } = await pool.query(
          `SELECT t."id" AS id, (${c.owner.typeExpr}) AS ot, (${c.owner.idExpr}) AS oid,
                  t."${c.plain}"::text AS v${c.blind ? `, t."${c.blind.from}"::text AS b` : ""}
             FROM "${c.table}" t ${c.owner.join}
            WHERE t."${c.enc}" IS NULL AND t."${c.plain}" IS NOT NULL AND (${c.owner.idExpr}) IS NOT NULL
            ORDER BY t."id" LIMIT ${BATCH}`,
        );
        if (rows.length === 0) break;
        for (const r of rows) {
          const owner = { type: r.ot as OwnerType, id: r.oid as string };
          const enc = await encryptField(owner, aad(c.table, c.enc), r.v);
          if (c.blind && r.b != null) {
            const blind = await blindIndex(owner, aad(c.table, c.blind.column), r.b);
            await pool.query(`UPDATE "${c.table}" SET "${c.enc}" = $1, "${c.blind.column}" = $2 WHERE "id" = $3 AND "${c.enc}" IS NULL`, [enc, blind, r.id]);
          } else {
            await pool.query(`UPDATE "${c.table}" SET "${c.enc}" = $1 WHERE "id" = $2 AND "${c.enc}" IS NULL`, [enc, r.id]);
          }
        }
        done += rows.length;
      }
      total += done;
      console.log(`${c.table}.${c.plain}: ${done} row(s) encrypted`);
    }
    console.log(`Backfill complete: ${total} value(s).`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
