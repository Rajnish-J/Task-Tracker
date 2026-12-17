// AND-SEC-07: re-wrap every data key under the active master-key version.
// Data is untouched. Idempotent and resumable: keys already on the active
// version are skipped. Old master versions must stay set until this finishes.
// Run with:  npm run db:keys:rotate
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { envMasterKeys, unwrapDataKey, wrapDataKey, type OwnerType } from "../lib/security/crypto";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

async function main() {
  const active = envMasterKeys.activeVersion();
  const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
  let rotated = 0;
  let skipped = 0;
  try {
    const { rows } = await pool.query(
      `SELECT "ownerType", "ownerId", "wrappedKey", "kekVersion" FROM "DataKey"`,
    );
    for (const r of rows) {
      if (r.kekVersion === active) {
        skipped++;
        continue;
      }
      const owner = { type: r.ownerType as OwnerType, id: r.ownerId as string };
      const raw = unwrapDataKey(owner, { wrappedKey: r.wrappedKey, kekVersion: r.kekVersion });
      const next = wrapDataKey(owner, raw, active);
      // Guard on the old version so a concurrent rotation can't be overwritten.
      await pool.query(
        `UPDATE "DataKey" SET "wrappedKey" = $1, "kekVersion" = $2 WHERE "ownerType" = $3 AND "ownerId" = $4 AND "kekVersion" = $5`,
        [next.wrappedKey, next.kekVersion, owner.type, owner.id, r.kekVersion],
      );
      rotated++;
    }
    console.log(`Rotated ${rotated} key(s) to master version ${active}; ${skipped} already current.`);
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
