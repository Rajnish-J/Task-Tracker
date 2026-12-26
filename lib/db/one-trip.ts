import { neon } from "@neondatabase/serverless";

import { scopeStatement } from "@/lib/db/user-context";

// CHAT-SPEED-04: a single query under a user's row-level security in one
// database trip instead of three. Neon runs the batch as one transaction, and the
// setting is local to it, so nothing is left behind for the next request.
// Off unless DB_ONE_TRIP=1.
export const oneTripEnabled = () => process.env.DB_ONE_TRIP === "1";

type QueryConfig = { text: string; values?: unknown[]; rowMode?: string; types?: unknown };

/* eslint-disable @typescript-eslint/no-explicit-any */
export function createOneTrip(connectionString: string) {
  const sql = neon(connectionString) as any;

  return async (uid: string, query: string | QueryConfig, params?: unknown[]) => {
    const config: QueryConfig = typeof query === "string" ? { text: query } : query;
    const [, result] = await sql.transaction(
      [
        sql(scopeStatement(uid)),
        // The driver reads `types` only here, on the query itself. Given to
        // neon() or transaction() it is ignored: times then lose their
        // milliseconds, and in raw SQL shift by the server's time zone.
        sql(config.text, params ?? config.values ?? [], config.types ? { types: config.types } : {}),
      ],
      { arrayMode: config.rowMode === "array", fullResults: true },
    );
    return result;
  };
}
