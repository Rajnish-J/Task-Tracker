import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { effect } from "@/lib/finance/ledger";
import { CREATE_ACCOUNT, emptyDecisions, type ImportDecisions } from "@/lib/finance/import/decisions";
import { DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import type { CategoryRef, MappingContext } from "@/lib/finance/import/mapping";
import { parseMoneyManager } from "@/lib/finance/import/money-manager";
import { parseMonthlySheets } from "@/lib/finance/import/monthly-sheets";
import { buildPlan, NEW_ACCOUNT_PREFIX, type ExistingTransaction, type Plan, type PlanAccount } from "@/lib/finance/import/plan";
import type { ParsedSource } from "@/lib/finance/import/types";
import { readWorkbook } from "@/lib/finance/import/xlsx";

const categories: CategoryRef[] = DEFAULT_CATEGORIES.flatMap((c, i) => [
  { id: `c${i}`, kind: c.kind, parentId: null, name: c.name },
  ...c.subcategories.map((s, j) => ({ id: `c${i}s${j}`, kind: c.kind, parentId: `c${i}`, name: s })),
]);
const mapping: MappingContext = { categories, saved: [] };

const root = process.cwd();
const fileA = join(root, "lib/finance/__tests__/import/fixtures/monthly-sheets.xlsx");
const fileB = join(root, "lib/finance/__tests__/import/fixtures/money-manager.xlsx");

async function load(path: string) {
  const bytes = readFileSync(path);
  return readWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

// An in-memory stand-in for the database, applying a plan the way a commit does.
class MemoryLedger {
  accounts: PlanAccount[] = [{ id: "bank", name: "Bank", openingBalanceMinor: 0, openingDate: null }];
  existing: ExistingTransaction[] = [];
  private next = 1;

  plan(parsed: ParsedSource, decisions: ImportDecisions): Plan {
    return buildPlan({ parsed, decisions, accounts: this.accounts, mapping, existing: this.existing });
  }

  // What commit does: plan once to learn which accounts are new, give them
  // final ids, then plan again so the fingerprints use those ids.
  commit(parsed: ParsedSource, decisions: ImportDecisions): Plan {
    const first = this.plan(parsed, decisions);
    const newAccountIds = Object.fromEntries(first.newAccounts.map((a) => [a.tempId.replace(NEW_ACCOUNT_PREFIX, ""), `acct${this.next++}`]));
    const plan = buildPlan({ parsed, decisions, accounts: this.accounts, mapping, existing: this.existing, newAccountIds });
    this.apply(plan);
    return plan;
  }

  private apply(plan: Plan) {
    for (const created of plan.newAccounts) {
      this.accounts.push({ id: created.tempId, name: created.name, openingBalanceMinor: 0, openingDate: null });
    }
    const real = (id: string | null) => id;
    for (const opening of plan.openings) {
      const account = this.accounts.find((a) => a.id === real(opening.accountId))!;
      account.openingBalanceMinor = opening.balanceMinor;
      account.openingDate = opening.date;
    }
    for (const t of [...plan.transactions, ...plan.adjustments]) {
      this.existing.push({
        id: `t${this.next++}`,
        date: t.date,
        kind: t.kind,
        amountMinor: t.amountMinor,
        accountId: real(t.accountId) as string,
        toAccountId: real(t.toAccountId),
        description: t.description,
        fingerprint: t.fingerprint,
      });
    }
  }

  balance(name: string): number {
    const account = this.accounts.find((a) => a.name === name)!;
    let total = account.openingBalanceMinor;
    for (const t of this.existing) {
      if (account.openingDate !== null && t.date < account.openingDate) continue;
      if (t.accountId === account.id) total += effect(t.kind, t.amountMinor, "from");
      if (t.toAccountId === account.id) total += effect(t.kind, t.amountMinor, "to");
    }
    return total;
  }
}

const decide = (parsed: ParsedSource, patch: Partial<ImportDecisions> & { skipSheets?: string[] } = {}): ImportDecisions => {
  const base = emptyDecisions();
  const { skipSheets = [], ...rest } = patch;
  return {
    ...base,
    ...rest,
    options: {
      ...base.options,
      sheets: parsed.sheets.filter((s) => s.isData && !skipSheets.includes(s.name)).map((s) => s.name),
      defaultAccountId: "bank",
      ...rest.options,
    },
  };
};

describe.skipIf(!existsSync(fileA) || !existsSync(fileB))("the initial load runbook (FT-IMPORT-09)", () => {
  it("File A then File B reproduce the expected counts, months and balances; re-import inserts nothing", async () => {
    const a = parseMonthlySheets(await load(fileA));
    const b = parseMoneyManager(await load(fileB));
    const ledger = new MemoryLedger();

    // File A, Aug 2026 sheet excluded, default account Bank.
    const preview = ledger.plan(a, decide(a, { skipSheets: ["Aug 2026"] }));
    expect(preview.blockers).toEqual([]);
    const planA = ledger.commit(a, decide(a, { skipSheets: ["Aug 2026"] }));
    expect(planA.blockers).toEqual([]);
    expect(planA.counts).toMatchObject({ considered: 956, newRows: 952, checkpoints: 4, possibleDuplicates: 0, errors: 0 });
    expect(planA.transactions.filter((t) => t.kind === "expense")).toHaveLength(913);
    expect(planA.transactions.filter((t) => t.kind === "income")).toHaveLength(39);
    expect(planA.counts).toMatchObject({ matches: 1, adjustments: 3, openings: 0 });
    expect(planA.adjustments.map((t) => [t.date, t.amountMinor])).toEqual([
      ["2025-07-01", -1284450],
      ["2026-01-01", -1498400],
      ["2026-07-01", 73300],
    ]);
    expect(planA.adjustments[0].description).toBe("Imported balance check: recorded ₹750, computed ₹13,594.50");

    // File B: Accounts → Bank (alias), create Cash.
    const planB = ledger.commit(b, decide(b, { accounts: { cash: CREATE_ACCOUNT } }));
    expect(planB.blockers).toEqual([]);
    expect(planB.counts).toMatchObject({ considered: 208, newRows: 206, checkpoints: 2, possibleDuplicates: 0, alreadyImported: 0, errors: 0 });
    expect(planB.transactions.filter((t) => t.kind === "expense")).toHaveLength(192);
    expect(planB.transactions.filter((t) => t.kind === "income")).toHaveLength(12);
    expect(planB.transactions.filter((t) => t.kind === "transfer")).toHaveLength(2);
    expect(planB.openings).toMatchObject([{ balanceMinor: 475000, date: "2026-08-01" }]);
    expect(planB.adjustments.map((t) => t.amountMinor)).toEqual([9594300]);

    // Closing balances as of 28 Nov 2026.
    expect(ledger.balance("Bank")).toBe(26317000);
    expect(ledger.balance("Cash")).toBe(254900);

    // Per-month income and spent across both imports (checkpoints excluded).
    const months = new Map<string, { income: number; spent: number }>();
    for (const plan of [planA, planB]) {
      for (const m of plan.months) {
        const entry = months.get(m.month) ?? { income: 0, spent: 0 };
        entry.income += m.incomeMinor;
        entry.spent += m.spentMinor;
        months.set(m.month, entry);
      }
    }
    const expected: [string, number, number][] = [
      ["2024-08", 2500, 1920], ["2024-09", 1500, 1906], ["2025-03", 13000, 8315.5], ["2025-04", 12000, 8817],
      ["2025-05", 14500, 10398], ["2025-06", 25643, 24192], ["2025-07", 27414, 14161], ["2025-08", 33380, 51650],
      ["2025-09", 35150, 11757], ["2025-10", 6000, 17008], ["2025-11", 1500, 9511], ["2025-12", 28192, 11315],
      ["2026-01", 29191, 17625], ["2026-02", 28192, 71389], ["2026-03", 69407, 26173], ["2026-04", 28192, 20075],
      ["2026-05", 28742, 17082], ["2026-06", 38191, 69910], ["2026-07", 0, 14640], ["2026-08", 73792, 19204],
      ["2026-09", 50093, 15250], ["2026-10", 56710, 27755], ["2026-11", 73747, 14861],
    ];
    for (const [month, income, spent] of expected) {
      expect([month, months.get(month)?.income, months.get(month)?.spent]).toEqual([month, Math.round(income * 100), Math.round(spent * 100)]);
    }

    // Importing File B again inserts nothing and changes no balance.
    // A stale "create Cash" choice must reuse the Cash account, not duplicate it.
    const stale = ledger.plan(b, decide(b, { accounts: { cash: CREATE_ACCOUNT } }));
    expect(stale.newAccounts).toEqual([]);
    expect(stale.counts).toMatchObject({ newRows: 0, alreadyImported: 206 });
    const again = ledger.plan(b, decide(b));
    expect(again.counts).toMatchObject({ newRows: 0, alreadyImported: 206, possibleDuplicates: 0, adjustments: 0, openings: 0, matches: 2 });
    // ...and neither does File A.
    const againA = ledger.plan(a, decide(a, { skipSheets: ["Aug 2026"] }));
    expect(againA.counts).toMatchObject({ newRows: 0, alreadyImported: 952, adjustments: 0 });
  });
});

describe("buildPlan decisions", () => {
  const book = (rows: ParsedSource["rows"]): ParsedSource => ({
    format: "monthly_sheets",
    sheets: [{ name: "S", rowCount: rows.length, isData: true }],
    rows,
    errors: [],
    warnings: [],
    summary: [],
  });
  const src = (n: number, patch = {}) => ({
    sheet: "S",
    rowNumber: n,
    date: "2026-01-05",
    time: null,
    kind: "expense" as const,
    sourceCategory: "Food",
    sourceSubcategory: null,
    description: "Tea",
    amountMinor: 5000,
    sourceAccount: null,
    targetAccount: null,
    ...patch,
  });

  it("blocks on an unmapped category and a missing default account", () => {
    const parsed = book([src(2, { sourceCategory: "Pets" })]);
    const ledger = new MemoryLedger();
    const plan = ledger.plan(parsed, { ...decide(parsed), options: { ...decide(parsed).options, defaultAccountId: null } });
    expect(plan.blockers).toEqual(expect.arrayContaining(["Choose a default account"]));
    const unmapped = ledger.plan(parsed, decide(parsed));
    expect(unmapped.blockers.join()).toMatch(/categor/);
    expect(unmapped.transactions).toHaveLength(0);
  });

  it("honours a chosen category and rejects one of the wrong kind", () => {
    const parsed = book([src(2, { sourceCategory: "Pets" })]);
    const ledger = new MemoryLedger();
    const key = "expense|pets|";
    const other = categories.find((c) => c.name === "Other")!;
    const ok = ledger.plan(parsed, decide(parsed, { categories: { [key]: { categoryId: other.id, subcategoryId: null } } }));
    expect(ok.transactions[0].categoryId).toBe(other.id);
    expect(ok.mappingsUsed).toHaveLength(1);
    const salary = categories.find((c) => c.name === "Salary")!;
    const bad = ledger.plan(parsed, decide(parsed, { categories: { [key]: { categoryId: salary.id, subcategoryId: null } } }));
    expect(bad.counts.errors).toBe(1);
    expect(bad.transactions).toHaveLength(0);
  });

  it("applies the sheet and date filters, and the include toggle", () => {
    const parsed = book([src(2), src(3, { date: "2026-02-01" }), src(4, { description: "Lunch" })]);
    const ledger = new MemoryLedger();
    const base = decide(parsed);
    const range = ledger.plan(parsed, { ...base, options: { ...base.options, from: "2026-02-01" } });
    expect(range.transactions.map((t) => t.rowKey)).toEqual(["S!3"]);
    const off = ledger.plan(parsed, { ...base, include: { "S!2": false } });
    expect(off.transactions.map((t) => t.rowKey)).toEqual(["S!3", "S!4"]);
  });

  it("excludes a possible duplicate until it is toggled on; two identical rows in a file are both new", () => {
    const parsed = book([src(2), src(3)]);
    const ledger = new MemoryLedger();
    expect(ledger.plan(parsed, decide(parsed)).counts.newRows).toBe(2);
    ledger.existing.push({ id: "x", date: "2026-01-04", kind: "expense", amountMinor: 5000, accountId: "bank", toAccountId: null, description: "old", fingerprint: null });
    const plan = ledger.plan(parsed, decide(parsed));
    expect(plan.counts).toMatchObject({ possibleDuplicates: 2, newRows: 0 });
    const included = ledger.plan(parsed, decide(parsed, { include: { "S!2": true } }));
    expect(included.transactions.map((t) => t.rowKey)).toEqual(["S!2"]);
  });

  it("treats a checkpoint as normal income when toggled", () => {
    const parsed = book([src(2, { kind: "income", sourceCategory: "Other", description: "Last month balance carried forwarded", amountMinor: 100000 })]);
    const ledger = new MemoryLedger();
    expect(ledger.plan(parsed, decide(parsed)).counts).toMatchObject({ checkpoints: 1, newRows: 0, openings: 1 });
    const plan = ledger.plan(parsed, decide(parsed, { asIncome: ["S!2"] }));
    expect(plan.counts).toMatchObject({ checkpoints: 0, newRows: 1 });
  });
});
