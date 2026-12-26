// AND-ACL-04: proves the database itself refuses another user's rows.
// Creates three temporary users (A owns data, B is a stranger, C is a team
// member) through the admin connection, then connects as the restricted app
// role (DATABASE_URL) and checks, table by table, that:
//   - B reads nothing of A's, and B's updates and deletes touch nothing;
//   - B cannot insert rows claiming to belong to A or to A's team;
//   - A and C (a team member) see what they should, inside and outside teams.
// The temporary rows are removed in `finally`, even when a check fails.
//
// Needs DATABASE_URL (restricted role) and DATABASE_URL_ADMIN (owner).
// Run with:  npm run db:security:rls
import { Pool, neonConfig } from "@neondatabase/serverless";
import { createId } from "@paralleldrive/cuid2";
import ws from "ws";

import { scopeStatement } from "../lib/db/user-context";

neonConfig.webSocketConstructor = ws;

// Every table with row-level security, from drizzle/0017_row_level_security.sql
// and 0018_chat_turn.sql.
const PROTECTED = [
  "UserPreference", "Conversation", "ChatMessage", "ChatTurn", "ChatApproval", "ChatUsage", "ChatTokenUsage", "Notification", "Tag", "Section", "Project", "Column", "Task",
  "StoryTask", "Team", "TeamMember", "TeamInvitation", "TeamMemberPermission", "DataKey", "HealthProfile",
  "FoodItem", "FoodImportBatch", "MealLog", "FoodEntry", "WaterLog", "ActivityLog", "BodyMetric", "FinanceAccount",
  "FinanceSettings", "FinanceCategory", "FinanceImportBatch", "FinanceRecurringRule", "FinanceTransaction",
  "FinanceRecurringOccurrence", "FinanceBudget", "FinanceCategoryMapping",
];

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  console.log(`${ok ? "OK  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) failures++;
}

async function main() {
  const adminUrl = process.env.DATABASE_URL_ADMIN;
  const appUrl = process.env.DATABASE_URL;
  if (!adminUrl || !appUrl || adminUrl === appUrl) {
    throw new Error("Set DATABASE_URL (restricted app role) and a different DATABASE_URL_ADMIN (owner).");
  }
  const admin = new Pool({ connectionString: adminUrl });
  const app = new Pool({ connectionString: appUrl });

  // Runs `fn` as `uid` in a transaction that is always rolled back.
  async function as<T>(uid: string, fn: (q: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount: number | null }>) => Promise<T>) {
    const client = await app.connect();
    try {
      await client.query("begin");
      await client.query(scopeStatement(uid));
      return await fn((sql, params) => client.query(sql, params) as never);
    } finally {
      await client.query("rollback").catch(() => undefined);
      client.release();
    }
  }
  const denied = async (uid: string, sql: string, params: unknown[] = []) => {
    try {
      await as(uid, (q) => q(sql, params));
      return false;
    } catch (e) {
      return (e as { code?: string }).code === "42501";
    }
  };

  const tag = createId().slice(0, 8);
  const [A, B, C] = ["a", "b", "c"].map((n) => `rls-${n}-${tag}`);
  const team = `rls-team-${tag}`;
  const ids = { tagA: `rls-tagA-${tag}`, tagT: `rls-tagT-${tag}`, noteA: `rls-noteA-${tag}` };

  try {
    const me = (await admin.query("select current_user as u, (select rolbypassrls from pg_roles where rolname = current_user) as bypass")).rows[0];
    const appRole = (await app.query("select current_user as u, (select rolbypassrls or rolsuper from pg_roles where rolname = current_user) as bypass")).rows[0];
    check(`app role ${appRole.u} cannot bypass RLS`, appRole.bypass === false, `(admin is ${me.u})`);

    for (const u of [A, B, C]) {
      await admin.query(`insert into "user" (id, name, email) values ($1, $1, $2)`, [u, `${u}@example.invalid`]);
    }
    await admin.query(`insert into "Team" (id, name, "creatorId") values ($1, 'rls', $2)`, [team, A]);
    await admin.query(`insert into "TeamMember" (id, "teamId", "userId", role) values ($1, $2, $3, 'owner'), ($4, $2, $5, 'member')`, [`${team}-ma`, team, A, `${team}-mc`, C]);
    await admin.query(`insert into "Tag" (id, name, color, "userId") values ($1, 'mine', '#000', $2)`, [ids.tagA, A]);
    await admin.query(`insert into "Tag" (id, name, color, "teamId") values ($1, 'shared', '#000', $2)`, [ids.tagT, team]);
    await admin.query(`insert into "Notification" (id, "userId", type, payload) values ($1, $2, 'x', '{}')`, [ids.noteA, A]);
    await admin.query(`insert into "DataKey" ("ownerType", "ownerId", "wrappedKey", "kekVersion") values ('user', $1, 'x', 1), ('team', $2, 'x', 1)`, [A, team]);

    // A chat of A's with one reply turn (CHAT-TURN-01). Both go with the user.
    const chat = `rls-chat-${tag}`;
    const turn = `rls-turn-${tag}`;
    await admin.query(`insert into "Conversation" (id, title, "userId", "updatedAt") values ($1, 'rls', $2, now())`, [chat, A]);
    await admin.query(`insert into "ChatTurn" (id, "conversationId", model) values ($1, $2, 'x')`, [turn, chat]);
    check("A reads her ChatTurn", (await as(A, (q) => q(`select 1 from "ChatTurn" where id = $1`, [turn]))).rows.length === 1);
    check("B cannot read A's ChatTurn", (await as(B, (q) => q(`select 1 from "ChatTurn" where id = $1`, [turn]))).rows.length === 0);
    const turnUpd = (await as(B, (q) => q(`update "ChatTurn" set status = 'stopped' where id = $1`, [turn]))).rowCount;
    const turnDel = (await as(B, (q) => q(`delete from "ChatTurn" where id = $1`, [turn]))).rowCount;
    check("B's update and delete of ChatTurn touch 0 rows", turnUpd === 0 && turnDel === 0, `(upd ${turnUpd}, del ${turnDel})`);
    check("B cannot add a ChatTurn to A's chat", await denied(B, `insert into "ChatTurn" (id, "conversationId", model, status) values ($1, $2, 'x', 'done')`, [createId(), chat]));

    // A delete of A's waiting to be approved (CHAT-SAFE-01).
    const approval = `rls-approval-${tag}`;
    await admin.query(`insert into "ChatApproval" (id, "conversationId", tool, args, "expiresAt") values ($1, $2, 'x', '{}', now())`, [approval, chat]);
    check("A reads her ChatApproval", (await as(A, (q) => q(`select 1 from "ChatApproval" where id = $1`, [approval]))).rows.length === 1);
    check("B cannot read A's ChatApproval", (await as(B, (q) => q(`select 1 from "ChatApproval" where id = $1`, [approval]))).rows.length === 0);
    const approvalUpd = (await as(B, (q) => q(`update "ChatApproval" set status = 'approved' where id = $1`, [approval]))).rowCount;
    check("B cannot approve A's delete", approvalUpd === 0, `(upd ${approvalUpd})`);

    // A's daily count (CHAT-LIMIT-04).
    await admin.query(`insert into "ChatUsage" ("userId", day, replies) values ($1, '2000-01-01', 1)`, [A]);
    check("A reads her ChatUsage", (await as(A, (q) => q(`select 1 from "ChatUsage" where "userId" = $1`, [A]))).rows.length === 1);
    check("B cannot read A's ChatUsage", (await as(B, (q) => q(`select 1 from "ChatUsage" where "userId" = $1`, [A]))).rows.length === 0);
    const usageUpd = (await as(B, (q) => q(`update "ChatUsage" set replies = 0 where "userId" = $1`, [A]))).rowCount;
    check("B cannot reset A's ChatUsage", usageUpd === 0, `(upd ${usageUpd})`);
    check("B cannot add ChatUsage for A", await denied(B, `insert into "ChatUsage" ("userId", day) values ($1, '2000-01-02')`, [A]));

    // A's daily tokens (CHAT-LIMIT-03).
    await admin.query(`insert into "ChatTokenUsage" ("userId", day, model, replies) values ($1, '2000-01-01', 'x', 1)`, [A]);
    check("A reads her ChatTokenUsage", (await as(A, (q) => q(`select 1 from "ChatTokenUsage" where "userId" = $1`, [A]))).rows.length === 1);
    check("B cannot read A's ChatTokenUsage", (await as(B, (q) => q(`select 1 from "ChatTokenUsage" where "userId" = $1`, [A]))).rows.length === 0);
    check("B cannot add ChatTokenUsage for A", await denied(B, `insert into "ChatTokenUsage" ("userId", day, model) values ($1, '2000-01-02', 'x')`, [A]));

    // The stranger sees none of the fixtures.
    for (const [table, id] of [["Tag", ids.tagA], ["Tag", ids.tagT], ["Notification", ids.noteA], ["Team", team]] as const) {
      const n = (await as(B, (q) => q(`select 1 from "${table}" where id = $1`, [id]))).rows.length;
      check(`B cannot read ${table} ${id.slice(0, 9)}…`, n === 0, `(saw ${n})`);
    }
    check("B cannot read A's or the team's DataKey", (await as(B, (q) => q(`select 1 from "DataKey" where "ownerId" in ($1, $2)`, [A, team]))).rows.length === 0);
    check("B sees no TeamMember rows of the team", (await as(B, (q) => q(`select 1 from "TeamMember" where "teamId" = $1`, [team]))).rows.length === 0);

    // ...and her writes touch nothing.
    for (const [table, id] of [["Tag", ids.tagA], ["Tag", ids.tagT], ["Notification", ids.noteA]] as const) {
      const upd = (await as(B, (q) => q(`update "${table}" set "${table === "Notification" ? "type" : "name"}" = 'hacked' where id = $1`, [id]))).rowCount;
      const del = (await as(B, (q) => q(`delete from "${table}" where id = $1`, [id]))).rowCount;
      check(`B's update and delete of ${table} touch 0 rows`, upd === 0 && del === 0, `(upd ${upd}, del ${del})`);
    }
    check("B cannot insert a Tag for A", await denied(B, `insert into "Tag" (id, name, color, "userId") values ($1, 'x', '#000', $2)`, [createId(), A]));
    check("B cannot insert a Tag into A's team", await denied(B, `insert into "Tag" (id, name, color, "teamId") values ($1, 'x', '#000', $2)`, [createId(), team]));
    check("B cannot add A to a team B is not in", await denied(B, `insert into "TeamMember" (id, "teamId", "userId", role) values ($1, $2, $3, 'member')`, [createId(), team, A]));
    check("B cannot plant a DataKey for A", await denied(B, `insert into "DataKey" ("ownerType", "ownerId", "wrappedKey", "kekVersion") values ('user', $1, 'x', 1)`, [A]));

    // A notification for someone else is allowed, and only the recipient reads it.
    const noteB = createId();
    check("B may notify A", !(await denied(B, `insert into "Notification" (id, "userId", type, payload) values ($1, $2, 'x', '{}')`, [noteB, A])));

    // The owner and the team member see what belongs to them.
    check("A reads her Tag", (await as(A, (q) => q(`select 1 from "Tag" where id = $1`, [ids.tagA]))).rows.length === 1);
    check("A reads the team Tag", (await as(A, (q) => q(`select 1 from "Tag" where id = $1`, [ids.tagT]))).rows.length === 1);
    check("C (member) reads the team Tag and DataKey", (await as(C, (q) => q(`select 1 from "Tag" where id = $1`, [ids.tagT]))).rows.length === 1 && (await as(C, (q) => q(`select 1 from "DataKey" where "ownerType"='team' and "ownerId" = $1`, [team]))).rows.length === 1);
    check("C cannot read A's personal Tag, Notification or DataKey", (await as(C, (q) => q(`select 1 from "Tag" where id = $1 union all select 1 from "Notification" where id = $2 union all select 1 from "DataKey" where "ownerType"='user' and "ownerId" = $3`, [ids.tagA, ids.noteA, A]))).rows.length === 0);
    check("C may add a team Tag", !(await denied(C, `insert into "Tag" (id, name, color, "teamId") values ($1, 'x', '#000', $2)`, [createId(), team])));

    // Every protected table: a stranger sees no rows, whatever the table holds.
    for (const table of PROTECTED) {
      const total = (await admin.query(`select count(*)::int as n from "${table}"`)).rows[0].n as number;
      const seen = (await as(B, (q) => q(`select count(*)::int as n from "${table}"`))).rows[0].n as number;
      // Global food rows are meant to be public; only B's own rows may show.
      const allowed = table === "FoodItem" ? (await as(B, (q) => q(`select count(*)::int as n from "FoodItem" where "ownerUserId" is null`))).rows[0].n : 0;
      check(`stranger sees no ${table} rows (${total} in table)`, seen === allowed, `(saw ${seen})`);
    }
  } finally {
    await admin.query(`delete from "Tag" where id = any($1)`, [Object.values(ids)]).catch(() => undefined);
    await admin.query(`delete from "DataKey" where ("ownerType" = 'user' and "ownerId" = any($1)) or ("ownerType" = 'team' and "ownerId" = $2)`, [[A, B, C], team]).catch(() => undefined);
    await admin.query(`delete from "Team" where id = $1`, [team]).catch(() => undefined);
    await admin.query(`delete from "user" where id = any($1)`, [[A, B, C]]).catch(() => undefined);
    await admin.end();
    await app.end();
  }
  console.log(failures ? `\n${failures} check(s) failed` : "\nAll row-level security checks passed");
  process.exitCode = failures ? 1 : 0;
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
