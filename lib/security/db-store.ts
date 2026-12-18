// DataKey table access for the crypto core. Kept apart so the core stays free
// of database imports and unit-testable with an in-memory store.
import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { dataKeys } from "@/lib/db/schema";

import type { DataKeyStore } from "./crypto";

export const dbDataKeyStore: DataKeyStore = {
  async get(owner) {
    const [row] = await db
      .select({ wrappedKey: dataKeys.wrappedKey, kekVersion: dataKeys.kekVersion })
      .from(dataKeys)
      .where(and(eq(dataKeys.ownerType, owner.type), eq(dataKeys.ownerId, owner.id)))
      .limit(1);
    return row ?? null;
  },
  async insertIfAbsent(owner, key) {
    await db
      .insert(dataKeys)
      .values({ ownerType: owner.type, ownerId: owner.id, ...key })
      .onConflictDoNothing();
  },
};
