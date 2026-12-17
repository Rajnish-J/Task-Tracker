import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import ws from "ws";

import * as schema from "@/lib/db/schema";

// The neon-serverless driver talks over WebSocket, which enables interactive
// transactions (db.transaction with awaits inside). In a Node runtime there is
// no global WebSocket, so wire up the `ws` polyfill.
neonConfig.webSocketConstructor = ws;

// Route non-transactional pool queries (every read + simple writes) over Neon's
// stateless HTTP fetch instead of the persistent WebSocket. The long-lived WS in
// a dev/serverless process gets torn down between requests, which surfaced as
// "Connection closed." errors on server-action writes. Transactions still use
// the WebSocket via pool.connect().
neonConfig.poolQueryViaFetch = true;

declare global {
  var __dbPool: Pool | undefined;
  var __dbAdminPool: Pool | undefined;
}

const pool =
  global.__dbPool ?? new Pool({ connectionString: process.env.DATABASE_URL });

if (process.env.NODE_ENV !== "production") {
  global.__dbPool = pool;
}

export const db = drizzle(pool, { schema });

// Admin connection: owns the tables, bypasses row-level security. Used only
// for better-auth's own tables (no per-user policy) and migrations/scripts.
// Falls back to DATABASE_URL until a separate admin URL is configured.
const adminPool =
  global.__dbAdminPool ??
  new Pool({
    connectionString:
      process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL,
  });

if (process.env.NODE_ENV !== "production") {
  global.__dbAdminPool = adminPool;
}

export const adminDb = drizzle(adminPool, { schema });

export type UserTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Runs `fn` in a transaction with `app.user_id` set, which the row-level
// security policies read. The setting is transaction-local (is_local = true),
// so it never leaks across pooled connections.
export async function withUserDb<T>(
  uid: string,
  fn: (tx: UserTx) => Promise<T>,
): Promise<T> {
  if (!uid) throw new Error("withUserDb requires a user id");
  return db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.user_id', ${uid}, true)`);
    return fn(tx);
  });
}
