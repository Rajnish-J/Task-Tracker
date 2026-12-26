import { readFileSync } from "node:fs";
import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import * as finance from "../finance-schema";
import * as health from "../health-schema";
import * as core from "../schema";

// better-auth's own tables are reached only over the admin connection.
const AUTH_TABLES = new Set(["user", "session", "account", "verification"]);
// Tables added after 0017 bring their policies in their own migration.
const read = (...files: string[]) => files.map((file) => readFileSync(file, "utf8")).join("\n");
const up = read("drizzle/0017_row_level_security.sql", "drizzle/0018_chat_turn.sql", "drizzle/0019_chat_approval.sql", "drizzle/0021_chat_allowance.sql", "drizzle/0022_chat_tokens.sql");
const down = read("drizzle/rls/0017_row_level_security_down.sql", "drizzle/rls/0018_chat_turn_down.sql", "drizzle/rls/0019_chat_approval_down.sql", "drizzle/rls/0021_chat_allowance_down.sql", "drizzle/rls/0022_chat_tokens_down.sql");

const tables = [core, health, finance]
  .flatMap((m) => Object.values(m))
  .filter((v): v is PgTable => is(v, PgTable))
  .map((t) => getTableName(t));

describe("row-level security migration", () => {
  it("covers every application table", () => {
    const missing = tables.filter((t) => !AUTH_TABLES.has(t) && !up.includes(`ALTER TABLE "${t}" ENABLE ROW LEVEL SECURITY`));
    expect(missing).toEqual([]);
  });

  it("forces RLS everywhere except TeamMember (read by the definer helper)", () => {
    const unforced = tables.filter(
      (t) => up.includes(`ALTER TABLE "${t}" ENABLE`) && !up.includes(`ALTER TABLE "${t}" FORCE ROW LEVEL SECURITY`),
    );
    expect(unforced).toEqual(["TeamMember"]);
  });

  it("has a down path for every table and function", () => {
    for (const t of tables.filter((t) => up.includes(`ALTER TABLE "${t}" ENABLE`))) {
      // Dropping the table takes its policies with it.
      if (!down.includes(`DROP TABLE IF EXISTS "${t}"`)) {
        expect(down).toContain(`ALTER TABLE "${t}" DISABLE ROW LEVEL SECURITY`);
      }
    }
    for (const fn of ["app_uid()", "app_is_team_member(text)", "app_has_invitation(text)"]) {
      expect(down).toContain(`DROP FUNCTION IF EXISTS ${fn}`);
    }
  });
});
