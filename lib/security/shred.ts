// Runs on the admin connection: it is called from the account-deletion hook, after the user and their session are gone.
// Crypto-shredding (AND-SEC-07): deleting an owner's data key makes every copy
// of that owner's ciphertext, backups included, permanently unreadable.
import { and, eq } from "drizzle-orm";

import { adminDb as db } from "@/lib/db";
import { dataKeys } from "@/lib/db/schema";

import { clearKeyCache, type Owner } from "./crypto";

type Executor = Pick<typeof db, "delete">;

export async function shredOwnerKey(owner: Owner, executor: Executor = db) {
  await executor
    .delete(dataKeys)
    .where(and(eq(dataKeys.ownerType, owner.type), eq(dataKeys.ownerId, owner.id)));
  clearKeyCache();
}
