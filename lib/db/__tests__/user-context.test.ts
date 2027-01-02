import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  assertSafeUserId,
  beginUserContext,
  currentUserId,
  runAsUser,
  scopeStatement,
} from "../user-context";

describe("user context", () => {
  it("is empty outside a scope and set inside runAsUser", () => {
    expect(currentUserId()).toBeUndefined();
    runAsUser("user_1", () => expect(currentUserId()).toBe("user_1"));
  });

  it("fills a holder created before an await", async () => {
    await runAsUser("a", async () => {
      const holder = beginUserContext();
      await Promise.resolve();
      expect(holder.uid).toBe("a");
    });
  });

  it("refuses ids that could escape the SQL", () => {
    expect(() => assertSafeUserId("x'; drop table t;--")).toThrow();
    expect(() => assertSafeUserId("")).toThrow();
    expect(scopeStatement("abc-123_X")).toBe("select set_config('app.user_id', 'abc-123_X', true)");
  });
});

// Every module that talks to the restricted app connection must be reviewed:
// it either runs inside a request scoped by getScopedSession (all of these do)
// or uses adminDb on purpose. A new importer fails here until it is added.
const ALLOWED_DB_IMPORTERS = new Set([
  "app/(workspace)/(finance)/(app)/finance/import/page.tsx",
  "app/(workspace)/(finance)/(app)/finance/settings/categories/page.tsx",
  "app/actions.ts",
  "app/api/chat/conversations/[conversationId]/route.ts",
  "app/api/chat/conversations/route.ts",
  "app/api/chat/route.ts",
  "app/finance-actions.ts",
  "lib/ai/approvals.ts",
  "lib/ai/context.ts",
  "lib/ai/tools.ts",
  "lib/ai/tools/finance.ts",
  "lib/ai/tools/health.ts",
  "lib/ai/turn-store.ts",
  "lib/data.ts",
  "lib/db/mutations.ts",
  "lib/db/permissions.ts",
  "lib/db/team-mutations.ts",
  "lib/finance/category-mutations.ts",
  "lib/finance/data.ts",
  "lib/finance/export-download.ts",
  "lib/finance/import/history.ts",
  "lib/finance/import/service.ts",
  "lib/finance/ledger-queries.ts",
  "lib/finance/mutations.ts",
  "lib/health/data.ts",
  "lib/health/export.ts",
  "lib/health/food-import-service.ts",
  "lib/health/food-search.ts",
  "lib/health/mutations.ts",
  "lib/preferences-data.ts",
  "lib/preferences-store.ts",
  "lib/security/db-store.ts",
  "lib/security/shred.ts",
  "lib/space.ts",
  "lib/team-data.ts",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "__tests__" || name.startsWith(".")) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

describe("database access review", () => {
  it("lists every module importing the app connection", () => {
    const root = process.cwd();
    const found = [...walk(join(root, "lib")), ...walk(join(root, "app"))]
      .map((p) => p.slice(root.length + 1))
      .filter((p) => /import\s*\{[^}]*\b(db|withUserDb)\b[^}]*\}\s*from\s*"@\/lib\/db"/.test(readFileSync(p, "utf8")))
      .sort();
    expect(found).toEqual([...ALLOWED_DB_IMPORTERS].sort());
  });
});
