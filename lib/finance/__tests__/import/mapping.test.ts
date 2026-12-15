import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import {
  checkMappingChoice,
  collectMappingKeys,
  collectSourceAccounts,
  mappingKeyOf,
  resolveAccounts,
  resolveMappings,
  type CategoryRef,
  type MappingContext,
} from "@/lib/finance/import/mapping";
import { parseMoneyManager } from "@/lib/finance/import/money-manager";
import { parseMonthlySheets } from "@/lib/finance/import/monthly-sheets";
import type { SourceRow } from "@/lib/finance/import/types";
import { readWorkbook } from "@/lib/finance/import/xlsx";

// The default set as a user would have it after seeding.
const categories: CategoryRef[] = DEFAULT_CATEGORIES.flatMap((c, i) => [
  { id: `c${i}`, kind: c.kind, parentId: null, name: c.name },
  ...c.subcategories.map((s, j) => ({ id: `c${i}s${j}`, kind: c.kind, parentId: `c${i}`, name: s })),
]);
const context: MappingContext = { categories, saved: [] };

const find = (name: string, parent?: string) =>
  categories.find((c) => c.name === name && (parent ? c.parentId === categories.find((p) => p.name === parent)?.id : c.parentId === null))!;

const row = (patch: Partial<SourceRow>): SourceRow => ({
  sheet: "S",
  rowNumber: 2,
  date: "2026-01-01",
  time: null,
  kind: "expense",
  sourceCategory: "Food",
  sourceSubcategory: null,
  description: "",
  amountMinor: 100,
  sourceAccount: null,
  targetAccount: null,
  ...patch,
});

function resolveOne(patch: Partial<SourceRow>, ctx = context) {
  const key = mappingKeyOf(row(patch))!;
  return resolveMappings([key], ctx)[0];
}

describe("mappingKeyOf", () => {
  it("normalizes emoji, case and spacing; transfers have no key", () => {
    expect(mappingKeyOf(row({ sourceCategory: "🍜  Food ", sourceSubcategory: "Eating  Out" }))).toEqual({
      kind: "expense",
      category: "food",
      subcategory: "eating out",
    });
    expect(mappingKeyOf(row({ kind: "transfer" }))).toBeNull();
  });
});

describe("resolveMappings", () => {
  it("uses the default table, with a subcategory of the same name", () => {
    const r = resolveOne({ sourceCategory: "🍜 Food", sourceSubcategory: "snacks" });
    expect(r).toMatchObject({ origin: "default", categoryId: find("Food & Dining").id, subcategoryId: find("Snacks", "Food & Dining").id });
  });

  it("maps a blank subcategory to the category alone", () => {
    expect(resolveOne({ sourceCategory: "Food" })).toMatchObject({ origin: "default", subcategoryId: null });
  });

  it("splits one source category by subcategory (Social Life › haircut → Personal Care)", () => {
    const r = resolveOne({ sourceCategory: "Social Life", sourceSubcategory: "haircut" });
    expect(r.categoryId).toBe(find("Personal Care").id);
    expect(r.subcategoryId).toBe(find("Haircut", "Personal Care").id);
  });

  it("keeps income and expense apart (food → Refunds & Shares for income)", () => {
    expect(resolveOne({ kind: "income", sourceCategory: "food" }).categoryId).toBe(find("Refunds & Shares").id);
  });

  it("treats a carry-forward income category as a checkpoint", () => {
    expect(resolveOne({ kind: "income", sourceCategory: "📅 last month salary carry forward" })).toMatchObject({
      origin: "checkpoint",
      categoryId: null,
    });
  });

  it("prefers a saved mapping over the default", () => {
    const saved = { kind: "expense" as const, sourceCategoryNormalized: "food", sourceSubcategoryNormalized: "", categoryId: find("Other").id, subcategoryId: null };
    expect(resolveOne({ sourceCategory: "Food" }, { categories, saved: [saved] })).toMatchObject({ origin: "saved", categoryId: find("Other").id });
  });

  it("ignores a saved mapping whose category is gone", () => {
    const saved = { kind: "expense" as const, sourceCategoryNormalized: "food", sourceSubcategoryNormalized: "", categoryId: "deleted", subcategoryId: null };
    expect(resolveOne({ sourceCategory: "Food" }, { categories, saved: [saved] }).origin).toBe("default");
  });

  it("falls back to an exact name match, then to unmapped", () => {
    expect(resolveOne({ sourceCategory: "Education" }, context).origin).toBe("default");
    expect(resolveOne({ sourceCategory: "Apparel", sourceSubcategory: "odd" }).origin).toBe("name");
    expect(resolveOne({ sourceCategory: "Pets" }).origin).toBe("unmapped");
  });

  it("goes unmapped when the user deleted the default target", () => {
    const without = categories.filter((c) => c.name !== "Food & Dining" && c.parentId !== find("Food & Dining").id);
    expect(resolveOne({ sourceCategory: "Food" }, { categories: without, saved: [] }).origin).toBe("unmapped");
  });
});

describe("checkMappingChoice", () => {
  it("rejects a category of the other kind", () => {
    expect(checkMappingChoice("income", { categoryId: find("Other").id, subcategoryId: null }, categories)).toMatch(/income/);
    expect(checkMappingChoice("income", { categoryId: find("Salary").id, subcategoryId: null }, categories)).toBeNull();
  });

  it("rejects a subcategory under a different category", () => {
    const sub = find("Snacks", "Food & Dining");
    expect(checkMappingChoice("expense", { categoryId: find("Transport").id, subcategoryId: sub.id }, categories)).not.toBeNull();
  });
});

describe("resolveAccounts", () => {
  const accounts = [
    { id: "bank", name: "Bank" },
    { id: "cash", name: "Cash" },
  ];
  it("matches by name, aliases Accounts to Bank, and leaves the rest unmapped", () => {
    const r = resolveAccounts(["Accounts", "Cash", "Wallet"], accounts);
    expect(r.map((a) => [a.accountId, a.origin])).toEqual([["bank", "alias"], ["cash", "name"], [null, "unmapped"]]);
  });

  it("collects each source account once, transfers' target included", () => {
    const rows = [row({ sourceAccount: "Accounts" }), row({ sourceAccount: "cash" }), row({ sourceAccount: "Accounts", targetAccount: "Cash" })];
    expect(collectSourceAccounts(rows)).toEqual(["Accounts", "cash"]);
  });
});

const root = process.cwd();
const fileA = join(root, "lib/finance/__tests__/import/fixtures/monthly-sheets.xlsx");
const fileB = join(root, "lib/finance/__tests__/import/fixtures/money-manager.xlsx");

async function load(path: string) {
  const bytes = readFileSync(path);
  return readWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

describe.skipIf(!existsSync(fileA) || !existsSync(fileB))("the real workbooks", () => {
  it("map completely with the default table: zero manual work", async () => {
    for (const rows of [parseMonthlySheets(await load(fileA)).rows, parseMoneyManager(await load(fileB)).rows]) {
      const keys = collectMappingKeys(rows);
      const resolved = resolveMappings(keys.map((k) => k.key), context);
      const unmapped = resolved.filter((r) => r.origin === "unmapped").map((r) => r.key);
      expect(unmapped).toEqual([]);
    }
  });

  it("maps File B's accounts onto Bank and Cash", async () => {
    const rows = parseMoneyManager(await load(fileB)).rows;
    const accounts = [{ id: "bank", name: "Bank" }, { id: "cash", name: "Cash" }];
    const resolved = resolveAccounts(collectSourceAccounts(rows), accounts);
    expect(resolved.map((a) => a.accountId).sort()).toEqual(["bank", "cash"]);
  });
});
