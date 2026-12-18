import type { ImportDecisions } from "@/lib/finance/import/decisions";
import { canCommit, chooseAccount, chooseCategory, CREATE_ACCOUNT, checkPicked, exportFileName, exportQuery, importForm, statusLabel, toggleRow, toggleSheet, unmappedCategories } from "~/lib/finance/import";
import type { ImportPreview } from "~/lib/finance/types";

const decisions = (): ImportDecisions => ({ options: { sheets: ["Jan"], from: null, to: null, defaultAccountId: null }, categories: {}, accounts: {}, include: {}, asIncome: [] });
const preview = (over: Partial<ImportPreview> = {}): ImportPreview => ({
  fileName: "money.xlsx", fileHash: "abc", format: "monthly_sheets", sheets: [], hasSummary: false, dateRange: null, decisions: decisions(),
  categories: [{ id: "food", kind: "expense", parentId: null, name: "Food" }, { id: "salary", kind: "income", parentId: null, name: "Salary" }],
  accountOptions: [], categoryMappings: [], accountMappings: [], rows: [], months: [], blockers: [], errors: [], warnings: [],
  counts: { considered: 3, newRows: 3, checkpoints: 0, openings: 0, adjustments: 0, matches: 0, alreadyImported: 0, possibleDuplicates: 0, excluded: 0, errors: 0, blocked: 0 },
  ...over,
});
const mapping = (choice: { categoryId: string; subcategoryId: string | null } | null) => ({
  usage: { key: { kind: "expense" as const, category: "food", subcategory: "" }, categoryLabel: "Food", subcategoryLabel: null, count: 2, totalMinor: 500 }, origin: "unmapped" as const, choice,
});

describe("finance import", () => {
  it("checks the picked file like the server", () => {
    expect(checkPicked({ name: "a.xlsx", size: 1000 })).toBeNull();
    expect(checkPicked({ name: "a.csv", size: 10 })).toMatch(/\.xlsx/);
    expect(checkPicked({ name: "a.xlsx", size: 6 * 1024 * 1024 })).toMatch(/5 MB/);
  });

  it("builds the multipart body with the decisions and the hash", () => {
    const form = importForm({ uri: "file:///a.xlsx", name: "a.xlsx" }, decisions(), "abc");
    expect(form.get("decisions")).toBe(JSON.stringify(decisions()));
    expect(form.get("fileHash")).toBe("abc");
    expect(importForm({ uri: "u", name: "a.xlsx" }, null).get("decisions")).toBeNull();
  });

  it("blocks Import until every category is answered and nothing blocks", () => {
    expect(canCommit(preview())).toBe(true);
    expect(canCommit(preview({ blockers: ["x"] }))).toBe(false);
    expect(canCommit(preview({ categoryMappings: [mapping(null)] }))).toBe(false);
    expect(unmappedCategories(preview({ categoryMappings: [mapping(null), mapping({ categoryId: "food", subcategoryId: null })] }))).toHaveLength(1);
    expect(canCommit(preview({ counts: { ...preview().counts, newRows: 0 } }))).toBe(false);
  });

  it("refuses an income category for an expense row", () => {
    const p = preview({ categoryMappings: [mapping(null)] });
    const id = "expense|food|";
    expect(chooseCategory(p, decisions(), id, { categoryId: "salary", subcategoryId: null }).error).toMatch(/expense/i);
    const ok = chooseCategory(p, decisions(), id, { categoryId: "food", subcategoryId: null });
    expect(ok.error).toBeNull();
    expect(ok.decisions.categories[id]).toEqual({ categoryId: "food", subcategoryId: null });
  });

  it("edits decisions without mutating them", () => {
    const d = decisions();
    expect(chooseAccount(d, "bank", CREATE_ACCOUNT).accounts.bank).toBe(CREATE_ACCOUNT);
    expect(toggleRow(d, { key: "Jan!2", included: true }).include["Jan!2"]).toBe(false);
    expect(toggleSheet(d, "Jan").options.sheets).toEqual([]);
    expect(toggleSheet(d, "Feb").options.sheets).toEqual(["Jan", "Feb"]);
    expect(d.accounts).toEqual({});
    expect(statusLabel("possible_duplicate")).toBe("Possible duplicate");
  });

  it("asks the export route for the right window", () => {
    expect(exportQuery("xlsx", "all", "2026-12-17")).toEqual({ format: "xlsx" });
    expect(exportQuery("csv", "year", "2026-12-17")).toEqual({ format: "csv", from: "2026-01", to: "2026-12" });
    expect(exportQuery("xlsx", "12m", "2026-12-17")).toEqual({ format: "xlsx", from: "2026-01", to: "2026-12" });
    expect(exportQuery("xlsx", "12m", "2026-03-05").from).toBe("2025-04");
    expect(exportFileName("csv", "2026-12-17")).toBe("finance-export-2026-12-17.csv");
  });
});
