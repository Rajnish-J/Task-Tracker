import { neonConfig } from "@neondatabase/serverless";
import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { countTrips } from "../trips";
import { uniqueViolation } from "../unique-violation";
import { runAsUser } from "../user-context";

// lib/db against a stand-in for Neon's HTTP endpoint: what is sent, and what
// Drizzle makes of the answer.
type Sent = { queries?: { query: string; params: unknown[] }[] };
const sent: Sent[] = [];
let reply: { status: number; body: unknown };

const field = (name: string, dataTypeID: number) => ({ name, dataTypeID });
const empty = { fields: [], rows: [], rowCount: 0, command: "SELECT", rowAsArray: true };
const answer = (fields: object[], rows: unknown[][]) => ({
  status: 200,
  body: { results: [empty, { ...empty, fields, rows, rowCount: rows.length }] },
});

let db: typeof import("../index").db;
let schema: typeof import("../schema");
let sql: typeof import("drizzle-orm").sql;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@ep-x.us-east-1.aws.neon.tech/db");
  ({ db } = await import("../index"));
  schema = await import("../schema");
  ({ sql } = await import("drizzle-orm"));
  neonConfig.fetchFunction = async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  };
});
beforeEach(() => {
  sent.length = 0;
  vi.stubEnv("DB_ONE_TRIP", "1");
});
afterEach(() => vi.stubEnv("DB_ONE_TRIP", ""));

const readTurn = () =>
  db
    .select({ id: schema.chatTurns.id, startedAt: schema.chatTurns.startedAt })
    .from(schema.chatTurns)
    .where(eq(schema.chatTurns.id, "t1"));

describe("a single query in one trip", () => {
  it("sets the user first, in the same request, and counts one trip", async () => {
    reply = answer([field("id", 25), field("startedAt", 1114)], [["t1", "2026-01-02 03:04:05.678"]]);
    const trips = await countTrips(async (count) => {
      await runAsUser("user_1", async () => void (await readTurn()));
      return count();
    });
    expect(trips).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0].queries).toHaveLength(2);
    expect(sent[0].queries![0].query).toBe("select set_config('app.user_id', 'user_1', true)");
    expect(sent[0].queries![1].params).toEqual(["t1"]);
  });

  it("reads times as the usual way does: exact in a column, as sent in raw SQL", async () => {
    reply = answer([field("id", 25), field("startedAt", 1114)], [["t1", "2026-01-02 03:04:05.678"]]);
    const [row] = await runAsUser("user_1", async () => await readTurn());
    expect(row).toEqual({ id: "t1", startedAt: new Date("2026-01-02T03:04:05.678Z") });
    const raw = await runAsUser("user_1", async () => await db.execute(sql`select now()`));
    expect(raw.rows[0].startedAt).toBe("2026-01-02 03:04:05.678");
  });

  it("returns named rows and a row count for raw SQL", async () => {
    reply = answer([field("n", 23)], [["7"]]);
    const result = await runAsUser("user_1", async () => await db.execute(sql`select 7 as n`));
    expect(result.rows).toEqual([{ n: 7 }]);
    expect(result.rowCount).toBe(1);
  });

  it("keeps each request's own user when they run together", async () => {
    reply = answer([field("id", 25), field("startedAt", 1114)], []);
    await Promise.all(["a", "b", "c"].map((uid) => runAsUser(uid, async () => await readTurn())));
    const users = sent.map(({ queries }) => /'app\.user_id', '(\w)'/.exec(queries![0].query)![1]);
    expect(users.sort()).toEqual(["a", "b", "c"]);
  });

  it("still names the constraint a write ran into", async () => {
    reply = { status: 400, body: { message: "duplicate", code: "23505", constraint: "ChatTurn_pkey" } };
    const error = await runAsUser("user_1", async () => await readTurn()).catch((cause) => cause);
    expect(uniqueViolation(error)).toBe("ChatTurn_pkey");
  });

  it("is off unless asked for", async () => {
    vi.stubEnv("DB_ONE_TRIP", "");
    const pool = (db as unknown as { $client: { connect: () => Promise<unknown> } }).$client;
    const connect = vi.spyOn(pool, "connect").mockRejectedValue(new Error("used a connection"));
    const error = await runAsUser("user_1", async () => await readTurn()).catch((cause) => cause);
    expect(String(error.cause ?? error)).toContain("used a connection");
    expect(sent).toHaveLength(0);
    connect.mockRestore();
  });
});
