import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { ImportError } from "@/lib/finance/import/errors";
import { detectFormat } from "@/lib/finance/import/detect";
import { parseAmountMinor, parseDateCell } from "@/lib/finance/import/cells";
import { parseMonthlySheets } from "@/lib/finance/import/monthly-sheets";
import { readWorkbook, type WorkbookData } from "@/lib/finance/import/xlsx";

const HEADER = ["Date", "Type", "Category", "Sub Category", "Description", "Amount"];

const book = (...sheets: WorkbookData["sheets"]): WorkbookData => ({ sheets });

describe("detectFormat", () => {
  it("finds the monthly layout, ignoring case and spacing", () => {
    const wb = book({ name: "Aug 2026", rows: [["DATE", "type", " Category ", "sub_category", "Description", "AMOUNT"]] });
    expect(detectFormat(wb)).toBe("monthly_sheets");
  });

  it("finds Money Manager by Income/Expense and Account", () => {
    const wb = book({ name: "Money Manager", rows: [["Date", "Account", "Category", "Subcategory", "Note", "Income/Expense", "Amount"]] });
    expect(detectFormat(wb)).toBe("money_manager");
  });

  it("lists the headers it found when the format is unknown", () => {
    const wb = book({ name: "Sheet1", rows: [["Name", "Score"]] });
    try {
      detectFormat(wb);
      throw new Error("expected an error");
    } catch (error) {
      expect(error).toBeInstanceOf(ImportError);
      expect((error as ImportError).code).toBe("unsupported_format");
      expect((error as ImportError).message).toContain("Name, Score");
    }
  });
});

describe("cells", () => {
  it("turns rupees into paise", () => {
    expect(parseAmountMinor(17.5)).toEqual({ minor: 1750 });
    expect(parseAmountMinor("1,250.50")).toEqual({ minor: 125050 });
    expect(parseAmountMinor("50.0")).toEqual({ minor: 5000 });
    expect(parseAmountMinor(0.1 + 0.2)).toEqual({ minor: 30 });
  });

  it("rejects zero, negative, missing and huge amounts", () => {
    for (const bad of [0, -5, null, "abc", 2e8]) expect("error" in parseAmountMinor(bad as never)).toBe(true);
  });

  it("reads DD-MMM-YYYY text and real date cells", () => {
    expect(parseDateCell("31-Aug-2024")).toEqual({ date: "2024-08-31", time: null });
    expect(parseDateCell(new Date(Date.UTC(2026, 7, 1)))).toEqual({ date: "2026-08-01", time: null });
    expect(parseDateCell(new Date(Date.UTC(2026, 10, 28, 18, 15, 42)))).toEqual({ date: "2026-11-28", time: "18:15:42" });
    expect("error" in parseDateCell("31-Feb-2024")).toBe(true);
    expect("error" in parseDateCell(null)).toBe(true);
  });
});

describe("parseMonthlySheets", () => {
  const wb = book(
    { name: "Summary", rows: [["Month", "Total Income", "Total Expense", "Net"], ["Aug 2026", 100, 20.5, 79.5]] },
    {
      name: "Aug 2026",
      rows: [
        HEADER,
        ["31-Aug-2026", "Expense", "🍜 Food", null, "Tea", 17.5],
        [],
        ["01-Aug-2026", "income", "Salary", null, "Pay", 1000],
        [null, "Expense", "Other", null, "no date", 5],
        ["01-Sep-2026", "Expense", "Other", null, "wrong month", 5],
        ["02-Aug-2026", "Expense", "Other", "x", "bad amount", "oops"],
      ],
    },
  );

  it("parses rows with their Excel row numbers", () => {
    const parsed = parseMonthlySheets(wb);
    expect(parsed.rows.map((r) => [r.rowNumber, r.kind, r.amountMinor])).toEqual([
      [2, "expense", 1750],
      [4, "income", 100000],
      [6, "expense", 500],
    ]);
    expect(parsed.rows[0]).toMatchObject({ sheet: "Aug 2026", date: "2026-08-31", sourceCategory: "🍜 Food", sourceSubcategory: null, sourceAccount: null });
  });

  it("reports a bad row as an error and carries on", () => {
    const parsed = parseMonthlySheets(wb);
    expect(parsed.errors.map((e) => e.rowNumber)).toEqual([5, 7]);
    expect(parsed.errors[0].message).toMatch(/date/i);
  });

  it("warns, without erroring, about a date outside the sheet's month", () => {
    const parsed = parseMonthlySheets(wb);
    expect(parsed.warnings.map((w) => w.rowNumber)).toEqual([6]);
  });

  it("keeps the Summary sheet aside", () => {
    const parsed = parseMonthlySheets(wb);
    expect(parsed.summary).toEqual([{ label: "Aug 2026", incomeMinor: 10000, expenseMinor: 2050 }]);
    expect(parsed.sheets.find((s) => s.name === "Summary")?.isData).toBe(false);
    expect(parsed.rows.every((r) => r.sheet !== "Summary")).toBe(true);
  });

  it("accepts the app's own export layout (Account column, signed amounts, transfers)", () => {
    const exported = book({
      name: "Nov 2026",
      rows: [
        ["Date", "Type", "Account", "Category", "Sub Category", "Description", "Amount"],
        ["28-Nov-2026", "Expense", "Cash", "Food", "Snacks", "Tea", -50],
        ["28-Nov-2026", "Transfer", "Bank → Cash", null, null, "Top up", -1000],
        ["28-Nov-2026", "Adjustment", "Bank", null, null, "Balance check", 25],
      ],
    });
    const parsed = parseMonthlySheets(exported);
    expect(parsed.rows.map((r) => [r.kind, r.sourceAccount, r.targetAccount, r.amountMinor])).toEqual([
      ["expense", "Cash", null, 5000],
      ["transfer", "Bank", "Cash", 100000],
    ]);
    expect(parsed.warnings).toHaveLength(1);
  });
});

const fileA = join(process.cwd(), "lib/finance/__tests__/import/fixtures/monthly-sheets.xlsx");

describe.skipIf(!existsSync(fileA))("File A", () => {
  it("958 rows: 913 expense, 45 income, no errors", async () => {
    const bytes = readFileSync(fileA);
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    const workbook = await readWorkbook(buffer);
    expect(detectFormat(workbook)).toBe("monthly_sheets");
    const parsed = parseMonthlySheets(workbook);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(958);
    expect(parsed.rows.filter((r) => r.kind === "expense")).toHaveLength(913);
    expect(parsed.rows.filter((r) => r.kind === "income")).toHaveLength(45);
    expect(parsed.summary.length).toBeGreaterThan(0);
  });
});
