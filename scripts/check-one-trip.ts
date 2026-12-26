// CHAT-SPEED-04: checks DB_ONE_TRIP against a real database, through lib/db as
// the app uses it and as the restricted role:
//   - two users' queries running together each see only their own rows;
//   - the same holds straight after a query that fails;
//   - a query with no user sees nothing;
//   - transactions still work, and still roll back;
//   - both ways of querying return the same rows.
// Creates two temporary users and removes them in `finally`.
//
// Needs DATABASE_URL (restricted role) and DATABASE_URL_ADMIN (owner).
// Run with:  npm run db:one-trip:check
import { createId } from "@paralleldrive/cuid2";
import { eq, sql } from "drizzle-orm";

import { adminDb, db } from "../lib/db";
import { conversations, user } from "../lib/db/schema";
import { countTrips } from "../lib/db/trips";
import { runAsUser } from "../lib/db/user-context";

let failures = 0;
function check(name: string, ok: boolean, detail: unknown = "") {
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${ok ? "" : ` ${JSON.stringify(detail)}`}`);
  if (!ok) failures++;
}

// Awaited inside, because a Drizzle query only starts when it is awaited.
const as = <T>(uid: string, run: () => PromiseLike<T>) => runAsUser(uid, async () => await run());
const seen = (uid: string) => as(uid, () => db.select().from(conversations));
const only = (uid: string, rows: { userId: string }[]) =>
  rows.length === 1 && rows.every((row) => row.userId === uid);

async function main() {
  if (!process.env.DATABASE_URL_ADMIN || process.env.DATABASE_URL === process.env.DATABASE_URL_ADMIN) {
    throw new Error("Set DATABASE_URL (restricted app role) and a different DATABASE_URL_ADMIN (owner).");
  }
  process.env.DB_ONE_TRIP = "1";
  const tag = createId().slice(0, 8);
  const [A, B] = ["a", "b"].map((name) => `trip-${name}-${tag}`);
  try {
    for (const id of [A, B]) {
      await adminDb.insert(user).values({ id, name: id, email: `${id}@example.invalid` });
      await as(id, () => db.insert(conversations).values({ title: id, userId: id }));
    }

    const trips = await countTrips(async (count) => {
      await seen(A);
      return count();
    });
    check("a query takes one trip", trips === 1, trips);

    const many = await Promise.all(
      Array.from({ length: 60 }, async (_, at) => {
        const uid = at % 2 ? A : B;
        // Every fifth request fails first.
        if (at % 5 === 0) await as(uid, () => db.execute(sql`select 1 / 0`)).catch(() => undefined);
        return only(uid, await seen(uid));
      }),
    );
    check("60 requests from two users, some after an error, see only their own", many.every(Boolean), many);

    check("no user sees no rows", (await db.select().from(conversations)).length === 0);
    const refused = await as(B, () => db.insert(conversations).values({ title: "x", userId: A })).then(
      () => false,
      () => true,
    );
    check("B cannot add a chat for A", refused);
    const touched = await as(B, () =>
      db.update(conversations).set({ title: "hacked" }).where(eq(conversations.userId, A)).returning(),
    );
    check("B cannot change A's chat", touched.length === 0, touched);

    const undone = await as(A, () =>
      db.transaction(async (tx) => {
        await tx.update(conversations).set({ title: "changed" });
        check("a transaction sees its own write", (await tx.select().from(conversations))[0]?.title === "changed");
        throw new Error("undo");
      }),
    ).catch((error) => String(error.message));
    check("a transaction rolls back", undone === "undo" && (await seen(A))[0]?.title === A, undone);

    const fast = await seen(A);
    process.env.DB_ONE_TRIP = "";
    const usual = await seen(A);
    check("both ways return the same rows, dates included", JSON.stringify(fast) === JSON.stringify(usual), { fast, usual });

    const time = async (run: () => Promise<unknown>) => {
      const times: number[] = [];
      for (let i = 0; i < 9; i += 1) {
        const started = performance.now();
        await run();
        times.push(performance.now() - started);
      }
      return Math.round(times.sort((a, b) => a - b)[4]);
    };
    const usualMs = await time(() => seen(A));
    process.env.DB_ONE_TRIP = "1";
    const fastMs = await time(() => seen(A));
    console.log(`\nMedian query: ${usualMs} ms as usual, ${fastMs} ms in one trip`);
  } finally {
    for (const id of [A, B]) await adminDb.delete(user).where(eq(user.id, id)).catch(() => undefined);
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll one-trip checks passed");
  process.exit(failures ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
