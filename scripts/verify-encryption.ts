// AND-SEC-02: checks every protected column. Fails if a row still has plaintext
// without ciphertext, or if a ciphertext does not decrypt to its plaintext.
// After AND-SEC-08 the plaintext columns are gone; then it only checks that
// every ciphertext decrypts. Run with:  npm run db:encrypt:verify
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { decryptField, type OwnerType } from "../lib/security/crypto";
import { PROTECTED, aad, type ColumnKind } from "../lib/security/protected-columns";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

function same(kind: ColumnKind, plain: string, decrypted: string) {
  if (kind === "number") return Number(plain) === Number(decrypted);
  if (kind === "json") return JSON.stringify(JSON.parse(plain)) === JSON.stringify(JSON.parse(decrypted));
  return plain === decrypted;
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
  let failures = 0;
  try {
    for (const c of PROTECTED) {
      const hasPlain =
        (await pool.query(
          `SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
          [c.table, c.plain],
        )).rowCount! > 0;
      const { rows } = await pool.query(
        `SELECT t."id" AS id, (${c.owner.typeExpr}) AS ot, (${c.owner.idExpr}) AS oid,
                t."${c.enc}" AS e${hasPlain ? `, t."${c.plain}"::text AS v` : ""}
           FROM "${c.table}" t ${c.owner.join}
          WHERE t."${c.enc}" IS NOT NULL${hasPlain ? ` OR t."${c.plain}" IS NOT NULL` : ""}`,
      );
      let bad = 0;
      for (const r of rows) {
        if (!r.e) {
          bad++; // plaintext without ciphertext
          continue;
        }
        try {
          const dec = await decryptField({ type: r.ot as OwnerType, id: r.oid }, aad(c.table, c.enc), r.e);
          if (hasPlain && r.v != null && !same(c.kind, r.v, dec)) bad++;
        } catch {
          bad++;
        }
      }
      console.log(`${bad ? "FAIL" : "OK  "} ${c.table}.${c.enc} · ${rows.length} row(s)${bad ? ` · ${bad} bad` : ""}`);
      failures += bad;
    }
    console.log(failures ? `${failures} problem(s)` : "All protected columns round-trip.");
  } finally {
    await pool.end();
  }
  process.exitCode = failures ? 1 : 0;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
