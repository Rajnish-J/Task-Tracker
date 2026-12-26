import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { sql } from "drizzle-orm";
import ws from "ws";

import { createOneTrip, oneTripEnabled } from "@/lib/db/one-trip";
import * as schema from "@/lib/db/schema";
import { addTrip } from "@/lib/db/trips";
import { currentUserId, runAsUser, scopeStatement } from "@/lib/db/user-context";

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

// CI runs the browser tests against a throwaway Postgres behind a local stand-in
// for Neon's proxy, recognised by its host name. Never on a Vercel deployment.
if (process.env.DATABASE_URL?.includes("@db.localtest.me:") && !process.env.VERCEL) {
  neonConfig.fetchEndpoint = (host) => `http://${host}:4444/sql`;
  neonConfig.wsProxy = (host) => `${host}:4444/v2`;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineTLS = false;
  neonConfig.pipelineConnect = false;
}

declare global {
  var __dbPool: Pool | undefined;
  var __dbAdminPool: Pool | undefined;
}

const SCOPED = Symbol("scoped");

/* eslint-disable @typescript-eslint/no-explicit-any */
// Pool for the restricted app role. When the request is scoped to a user
// (lib/db/user-context.ts), every statement runs in a transaction that first
// sets `app.user_id`, which the row-level security policies read:
// - a plain query gets its own short transaction, in one trip if DB_ONE_TRIP=1;
// - an interactive transaction (db.transaction) is scoped right after BEGIN.
// Outside any user context it behaves as a plain pool, and the policies then
// match no rows.
class ScopedPool extends Pool {
  private oneTrip?: ReturnType<typeof createOneTrip>;

  async query(...args: any[]): Promise<any> {
    const uid = currentUserId();
    if (!uid) {
      addTrip();
      return (super.query as any)(...args);
    }
    if (oneTripEnabled()) {
      this.oneTrip ??= createOneTrip(process.env.DATABASE_URL!);
      addTrip();
      return this.oneTrip(uid, args[0], args[1]);
    }
    const client: any = await this.connect();
    try {
      await client.query(`begin; ${scopeStatement(uid)}`);
      const result = await (client.query as any)(...args);
      await client.query("commit");
      return result;
    } catch (error) {
      try {
        await client.query("rollback");
      } catch {
        // connection already gone
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async connect(...args: any[]): Promise<any> {
    const client: any = await (super.connect as any)(...args);
    // A pooled client comes back again and again; wrapping it each time would
    // repeat the scope statement once per earlier use.
    if (client[SCOPED]) return client;
    client[SCOPED] = true;
    const original = client.query.bind(client);
    client.query = async (...qargs: any[]) => {
      const first = qargs[0];
      const text: string = typeof first === "string" ? first : (first?.text ?? "");
      addTrip();
      const result = await original(...qargs);
      const uid = currentUserId();
      // A "begin; ..." from query() above already carries the scope.
      if (uid && /^\s*begin\b/i.test(text) && !text.includes(";")) {
        addTrip();
        await original(scopeStatement(uid));
      }
      return result;
    };
    return client;
  }
}

class CountingPool extends Pool {
  query(...args: any[]): any {
    addTrip();
    return (super.query as any)(...args);
  }
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const pool =
  global.__dbPool ??
  new ScopedPool({ connectionString: process.env.DATABASE_URL });

if (process.env.NODE_ENV !== "production") {
  global.__dbPool = pool;
}

export const db = drizzle(pool, { schema });

// Admin connection: owns the tables, bypasses row-level security. Used only
// for better-auth's own tables (no per-user policy) and migrations/scripts.
// Falls back to DATABASE_URL until a separate admin URL is configured.
const adminPool =
  global.__dbAdminPool ??
  new CountingPool({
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
  return runAsUser(uid, () =>
    db.transaction(async (tx) => {
      await tx.execute(sql.raw(scopeStatement(uid)));
      return fn(tx);
    }),
  );
}
