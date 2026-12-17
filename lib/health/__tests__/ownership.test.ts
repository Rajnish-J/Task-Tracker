import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

// Static guards for spec 10 HT-VALID-03 (personal-only health data). They read
// the source, not the database, so they run in every `npm test`; the
// two-user checks against a real database live in integration/ownership.test.ts.
//
// Review checklist these enforce:
//   - no teamId anywhere in the health module
//   - every write core takes the session's userId first
//   - no server action reads a userId from the request
//   - every action, loader and route that touches data resolves the user itself
//   - every UPDATE and DELETE in the write core is scoped by userId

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
  const parts = source.split(/\n(?=export )/);
  for (const part of parts) {
    const match = /^export async function (\w+)/.exec(part);
    if (match) out.set(match[1], part);
  }
  return out;
}

const HEALTH_SOURCES = [
  ...listFiles("lib/health", (name) => name.endsWith(".ts")),
  ...listFiles("components/health", (name) => /\.tsx?$/.test(name)),
  ...listFiles("app/(workspace)/(health)", (name) => /\.tsx?$/.test(name)),
  ...listFiles("app/api/health", (name) => name.endsWith(".ts")),
  "app/health-actions.ts",
];

describe("personal-only health module", () => {
  it("finds the health sources", () => {
    expect(HEALTH_SOURCES).toContain("lib/health/mutations.ts");
    expect(HEALTH_SOURCES).toContain("app/api/health/foods/search/route.ts");
    expect(HEALTH_SOURCES.length).toBeGreaterThan(50);
  });

  it("never mentions a teamId", () => {
    const offenders = HEALTH_SOURCES.filter((path) => /teamId/.test(code(read(path))));
    expect(offenders).toEqual([]);
  });
});

describe("write core (lib/health/mutations.ts)", () => {
  const source = code(read("lib/health/mutations.ts"));
  const cores = [...exportedFunctions(source).entries()].filter(([name]) => name.endsWith("Core"));

  it("takes the session's userId as every core's first parameter", () => {
    expect(cores.length).toBeGreaterThan(15);
    const offenders = cores
      .filter(([, body]) => !/^export async function \w+\(\s*userId: string[,)]/.test(body))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  it("scopes every UPDATE and DELETE by userId", () => {
    const statements = source.match(/\.(update|delete)\(\w+\)[\s\S]*?;/g) ?? [];
    expect(statements.length).toBeGreaterThan(10);
    // FoodItem's owner column is ownerUserId (null for the shared catalog).
    const unscoped = statements.filter((statement) => !/\.(userId|ownerUserId), userId\)/.test(statement));
    expect(unscoped).toEqual([]);
  });

  it("forces the owner of a custom food to the caller", () => {
    expect(source).toMatch(/toFoodItemRow\(row, userId\)/);
  });
});

describe("server actions (app/health-actions.ts)", () => {
  const source = code(read("app/health-actions.ts"));
  const actions = exportedFunctions(source);

  it("never reads a userId from the request", () => {
    expect(source).not.toMatch(/formData\.get\(\s*["'`]userId/);
    expect(source).not.toMatch(/\b(raw|input|values|parsed\.data)\.userId\b/);
    expect(source).not.toMatch(/userId\s*:\s*(raw|input|formData)/);
  });

  it("resolves the user from the session in every action that uses one", () => {
    expect(actions.size).toBeGreaterThan(20);
    const offenders = [...actions.entries()]
      .filter(([, body]) => /\buserId\b/.test(body) && !/const userId = await getHealthUserId\(\)/.test(body))
      .map(([name]) => name);
    expect(offenders).toEqual([]);
  });

  it("requires a session even for actions that don't need the id", () => {
    // Actions may delegate to a helper or loader that resolves the user itself.
    const resolvesUser = (body: string) =>
      /await getHealthUserId\(\)/.test(body) ||
      /return saveMeal\(/.test(body) ||
      /await getLastMealOfType\(/.test(body);
    expect(source).toMatch(/async function saveMeal\([^)]*\)[^{]*\{\s*const userId = await getHealthUserId\(\)/);
    const offenders = [...actions.entries()].filter(([, body]) => !resolvesUser(body)).map(([name]) => name);
    expect(offenders).toEqual([]);
  });
});

describe("loaders and routes", () => {
  it("scope every data loader to the session's user", () => {
    const source = code(read("lib/health/data.ts"));
    const loaders = source.split(/\n(?=export )/).filter((part) => /\bdb\b[.\s]/.test(part) && /^export /.test(part));
    expect(loaders.length).toBeGreaterThan(10);
    const offenders = loaders
      // Web loaders resolve the session's user; the *ForUser loaders behind the
      // mobile API take the userId the caller already authenticated.
      .filter((part) => !/getHealthUserId\(\)/.test(part) && !/^export async function \w+ForUser\(\s*userId: string/.test(part))
      .map((part) => /^export (?:const|async function) (\w+)/.exec(part)?.[1] ?? part.slice(0, 40));
    expect(offenders).toEqual([]);
  });

  it("answer API requests without a session with 401", () => {
    for (const path of ["app/api/health/foods/search/route.ts", "app/(workspace)/(health)/(app)/health/settings/export/route.ts"]) {
      const source = code(read(path));
      expect(source, path).toMatch(/getHealthApiUserId\(\)/);
      expect(source, path).toMatch(/status: 401/);
    }
  });
});
