// AND-SEC-09: time decrypting 20,000 transaction-sized rows (amount + description).
// Needs no database. Run with:  npm run db:security:bench
import { randomBytes } from "node:crypto";

import { configureCrypto, decryptField, decryptNumber, encryptField, encryptNumber, type Owner, type StoredKey } from "../lib/security/crypto";

const MASTER = randomBytes(32);
const rows = new Map<string, StoredKey>();
configureCrypto({
  masterKeys: { activeVersion: () => 1, get: () => MASTER },
  store: {
    get: async (o) => rows.get(o.id) ?? null,
    insertIfAbsent: async (o, k) => void (rows.has(o.id) || rows.set(o.id, k)),
  },
});
const owner: Owner = { type: "user", id: "bench" };
const N = 20_000;

async function main() {
  const sealed = await Promise.all(
    Array.from({ length: N }, async (_, i) => ({
      amount: await encryptNumber(owner, "FinanceTransaction.amountEnc", i / 100),
      description: await encryptField(owner, "FinanceTransaction.descriptionEnc", `Payment ${i} to a merchant`),
    })),
  );

  const start = performance.now();
  let total = 0;
  for (const r of sealed) {
    total += await decryptNumber(owner, "FinanceTransaction.amountEnc", r.amount);
    await decryptField(owner, "FinanceTransaction.descriptionEnc", r.description);
  }
  const ms = performance.now() - start;
  console.log(`Decrypted ${N} rows (2 fields each) in ${ms.toFixed(0)} ms (checksum ${total.toFixed(2)})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
