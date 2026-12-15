import { describe, expect, it } from "vitest";

import { DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import { emptyDecisions, type ImportDecisions } from "@/lib/finance/import/decisions";
import type { CategoryRef, MappingContext } from "@/lib/finance/import/mapping";
import { buildPlan, type ExistingTransaction, type PlanAccount } from "@/lib/finance/import/plan";
import { parseMonthlySheets } from "@/lib/finance/import/monthly-sheets";
import { readWorkbook } from "@/lib/finance/import/xlsx";
import { renderFinanceWorkbook } from "@/lib/finance/export";
import type { ExportRow } from "@/lib/finance/export-format";
import type { MonthKey } from "@/lib/finance/month";

// Export → import round trip (spec 13 FT-VALID-05): the workbook this app
// writes reads back through the importer, and importing it a second time
// finds every row already there and adds nothing.

const food = DEFAULT_CATEGORIES.find((c) => c.kind === "expense")!;
const income = DEFAULT_CATEGORIES.find((c) => c.kind === "income")!;
const categories: CategoryRef[] = DEFAULT_CATEGORIES.flatMap((c, i) => [
  { id: `c${i}`, kind: c.kind, parentId: null, name: c.name },
  ...c.subcategories.map((s, j) => ({ id: `c${i}s${j}`, kind: c.kind, parentId: `c${i}`, name: s })),
]);
const mapping: MappingContext = { categories, saved: [] };

const rows: ExportRow[] = [
  { date: "2026-10-03", kind: "expense", account: "Bank", toAccount: null, category: food.name, subcategory: null, description: "Groceries", amountMinor: 123450 },
  { date: "2026-10-09", kind: "income", account: "Bank", toAccount: null, category: income.name, subcategory: null, description: "Pay", amountMinor: 5000000 },
  { date: "2026-10-12", kind: "transfer", account: "Bank", toAccount: "Cash", category: null, subcategory: null, description: "Top up", amountMinor: 200000 },
  { date: "2026-11-02", kind: "expense", account: "Cash", toAccount: null, category: food.name, subcategory: null, description: "Tea", amountMinor: 5050 },
  // An adjustment is a balance check, not an import row.
  { date: "2026-11-05", kind: "adjustment", account: "Bank", toAccount: null, category: null, subcategory: null, description: "Balance check", amountMinor: -2500 },
];

const range = { from: "2026-10" as MonthKey, to: "2026-11" as MonthKey };

async function exported() {
  const buffer = await renderFinanceWorkbook(rows, [], range);
  const bytes = new Uint8Array(buffer as ArrayBuffer);
  return readWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

describe("export round trip", () => {
  it("writes a Summary, one sheet per month with rows, and a flat sheet", async () => {
    const workbook = await exported();
    expect(workbook.sheets.map((s) => s.name)).toEqual(["Summary", "Oct 2026", "Nov 2026", "All transactions"]);
  });

  it("imports every transaction once and a second import adds 0 rows", async () => {
    const parsed = parseMonthlySheets(await exported());
    // Adjustments are balance checks: skipped with a warning, never imported as rows.
    expect(parsed.rows).toHaveLength(4);
    expect(parsed.rows.map((r) => [r.date, r.kind, r.amountMinor])).toEqual(
      expect.arrayContaining([
        ["2026-10-03", "expense", 123450],
        ["2026-10-09", "income", 5000000],
        ["2026-10-12", "transfer", 200000],
        ["2026-11-02", "expense", 5050],
      ]),
    );

    const accounts: PlanAccount[] = [
      { id: "bank", name: "Bank", openingBalanceMinor: 0, openingDate: null },
      { id: "cash", name: "Cash", openingBalanceMinor: 0, openingDate: null },
    ];
    const decisions: ImportDecisions = {
      ...emptyDecisions(),
      options: {
        sheets: parsed.sheets.filter((s) => s.isData).map((s) => s.name),
        from: null,
        to: null,
        defaultAccountId: "bank",
      },
      accounts: { bank: "bank", cash: "cash" },
    };

    const first = buildPlan({ parsed, decisions, accounts, mapping, existing: [] });
    expect(first.blockers).toEqual([]);
    expect(first.counts).toMatchObject({ errors: 0, alreadyImported: 0 });
    const imported = first.transactions;
    expect(imported).toHaveLength(4);

    const existing: ExistingTransaction[] = imported.map((t, i) => ({
      id: `t${i}`,
      date: t.date,
      kind: t.kind,
      amountMinor: t.amountMinor,
      accountId: t.accountId as string,
      toAccountId: t.toAccountId,
      description: t.description,
      fingerprint: t.fingerprint,
    }));
    const second = buildPlan({ parsed, decisions, accounts, mapping, existing });
    expect(second.counts.newRows).toBe(0);
    expect(second.transactions).toEqual([]);
    expect(second.counts.alreadyImported).toBe(imported.length);
  });
});
