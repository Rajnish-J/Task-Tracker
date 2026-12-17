import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import * as finance from "@/lib/db/finance-schema";
import * as health from "@/lib/db/health-schema";
import * as core from "@/lib/db/schema";

import { PROTECTED, PROTECTED_COLUMNS, aad } from "../protected-columns";

const tables = new Map<string, ReturnType<typeof getTableConfig>>();
for (const mod of [finance, health, core]) {
  for (const v of Object.values(mod)) {
    if (v && typeof v === "object" && Symbol.for("drizzle:IsDrizzleTable") in v) {
      const cfg = getTableConfig(v as PgTable);
      tables.set(cfg.name, cfg);
    }
  }
}

describe("protected column registry", () => {
  it.each(PROTECTED.map((c) => [`${c.table}.${c.plain}`, c] as const))("%s has its Enc column in the schema", (_n, c) => {
    const cfg = tables.get(c.table);
    expect(cfg, `table ${c.table}`).toBeDefined();
    const names = cfg!.columns.map((x) => x.name);
    expect(names).toContain(c.plain);
    expect(names).toContain(c.enc);
    if (c.blind) {
      expect(names).toContain(c.blind.column);
      expect(names).toContain(c.blind.from);
    }
  });

  it("has no duplicate columns and builds table-scoped AAD labels", () => {
    const keys = PROTECTED_COLUMNS.map((c) => `${c.table}.${c.column}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(aad("Task", "titleEnc")).toBe("Task.titleEnc");
  });
});
