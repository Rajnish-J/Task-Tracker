import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

// Static guards for spec 13 FT-VALID-03 (personal-only finance data). They
// read the source, not the database, so they run in every `npm test`; the
// two-user checks against a real database are in integration/ownership.test.ts.
//
// Review checklist these enforce:
//   - no teamId anywhere in the finance module
//   - every write core takes the session's userId first
//   - no server action reads a userId from the request
//   - every UPDATE and DELETE in the write cores is scoped by userId
//   - revalidatePath only targets /finance
//   - the export route and the import actions check the session first

const ROOT = join(__dirname, "..", "..", "..");

function read(path: string): string {
  return readFileSync(join(ROOT, path), "utf8");
}

// Source without comments, so prose like "no teamId is read" doesn't count.
function code(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

function listFiles(dir: string, match: (name: string) => boolean): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "__tests__") out.push(...listFiles(path, match));
    } else if (match(entry.name)) {
      out.push(relative(ROOT, join(ROOT, path)).replace(/\\/g, "/"));
    }
  }
  return out;
}

// The text of each top-level `export async function name(...) { ... }` (up to
// the next top-level export), keyed by name.
function exportedFunctions(source: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const part of source.split(/\n(?=export )/)) {
    const match = /^export async function (\w+)/.exec(part);
    if (match) out.set(match[1], part);
  }
  return out;
}

const FINANCE_SOURCES = [
  ...listFiles("lib/finance", (name) => name.endsWith(".ts")),
  ...listFiles("components/finance", (name) => /\.tsx?$/.test(name)),
  ...listFiles("app/(workspace)/(finance)", (name) => /\.tsx?$/.test(name)),
  "app/finance-actions.ts",
];

describe("personal-only finance module", () => {
  it("finds the finance sources", () => {
    expect(FINANCE_SOURCES).toContain("lib/finance/mutations.ts");
    expect(FINANCE_SOURCES).toContain("app/(workspace)/(finance)/(app)/finance/settings/export/route.ts");
    expect(FINANCE_SOURCES.length).toBeGreaterThan(80);
  });

  it("never mentions a teamId", () => {
    const offenders = FINANCE_SOURCES.filter((path) => /teamId/.test(code(read(path))));
    expect(offenders).toEqual([]);
  });
});

describe("write cores (lib/finance/mutations.ts, category-mutations.ts)", () => {
  const files = ["lib/finance/mutations.ts", "lib/finance/category-mutations.ts"];

  it("take the session's userId as every core's first parameter", () => {
    const cores = files.flatMap((file) => [...exportedFunctions(code(read(file))).entries()]).filter(([name]) =>
      name.endsWith("Core"),
    );
    expect(cores.length).toBeGreaterThan(30);
    const offenders = cores
      .filter(([, body]) => !/^export async function \w+\(\s*userId: string[,)]/.test(body))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  it("scope every UPDATE and DELETE by userId", () => {
    const sources = [...files, "lib/finance/import/history.ts", "lib/finance/import/service.ts"];
    let checked = 0;
    const unscoped: string[] = [];
    for (const file of sources) {
      const statements = code(read(file)).match(/\.(update|delete)\(finance\w+\)[\s\S]*?;/g) ?? [];
      for (const statement of statements) {
        checked += 1;
        // A cascade from the user, or an id-list already filtered by userId in this statement.
        if (!/userId/.test(statement)) unscoped.push(`${file}: ${statement.replace(/\s+/g, " ").slice(0, 100)}`);
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(unscoped).toEqual([]);
  });
});

describe("server actions (app/finance-actions.ts)", () => {
  const source = code(read("app/finance-actions.ts"));
  const actions = exportedFunctions(source);

  it("never reads a userId from the request", () => {
    expect(source).not.toMatch(/formData\.get\(\s*["'`]userId/);
    expect(source).not.toMatch(/\b(raw|input|values|parsed\.data)\.userId\b/);
    expect(source).not.toMatch(/userId\s*:\s*(raw|input|formData)/);
  });

  it("resolves the user from the session in every action that writes", () => {
    expect(actions.size).toBeGreaterThan(30);
    // ruleAction and accountAction are the shared wrappers that resolve the session once for their actions.
    for (const helper of ["ruleAction", "accountAction"]) {
      const match = new RegExp(`async function ${helper}\\b[\\s\\S]*?\\n}\\n`).exec(source);
      expect(match?.[0], helper).toMatch(/getFinanceUserId\(\)/);
    }
    const offenders = [...actions.entries()]
      .filter(([, body]) => !/getFinanceUserId\(\)|\b(ruleAction|accountAction)\(/.test(body))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  it("only revalidates /finance paths", () => {
    const calls = source.match(/revalidatePath\([^)]*\)/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.filter((call) => !/revalidatePath\("\/finance"/.test(call))).toEqual([]);
  });

  it("checks the session before touching import data", () => {
    for (const name of ["previewFinanceImport", "commitFinanceImport", "undoFinanceImport"]) {
      const body = actions.get(name) ?? "";
      expect(body.indexOf("getFinanceUserId()"), name).toBeGreaterThan(-1);
      expect(body.indexOf("getFinanceUserId()"), name).toBeLessThan(body.search(/previewImport|commitImport|undoImportCore|readImportForm/));
    }
  });
});

describe("export route and pages", () => {
  it("the export route answers 401 without a session before reading anything", () => {
    const source = code(read("app/(workspace)/(finance)/(app)/finance/settings/export/route.ts"));
    const session = source.indexOf("getFinanceApiUserId()");
    expect(session).toBeGreaterThan(-1);
    expect(source).toMatch(/if \(!userId\) return fail\([^)]*401\)/);
    // The reads live in the shared helper, which only the route's signed-in
    // user reaches.
    expect(session).toBeLessThan(source.indexOf("await financeExportResponse("));
  });

  it("the account page 404s for an unknown or foreign id, the month page for a bad month", () => {
    expect(code(read("app/(workspace)/(finance)/(app)/finance/accounts/[accountId]/page.tsx"))).toMatch(
      /if \(!account\) notFound\(\)/,
    );
    expect(code(read("app/(workspace)/(finance)/(app)/finance/months/[month]/page.tsx"))).toMatch(
      /if \(!isSelectableMonth\(month, today\)\) notFound\(\)/,
    );
  });

  it("the app layout checks the session for every finance page", () => {
    expect(code(read("app/(workspace)/(finance)/(app)/layout.tsx"))).toMatch(/requireFinanceSession|getFinanceUserId/);
  });
});
