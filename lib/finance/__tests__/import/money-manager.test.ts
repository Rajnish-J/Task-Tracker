import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { detectFormat } from "@/lib/finance/import/detect";
import { parseMoneyManager } from "@/lib/finance/import/money-manager";
import { readWorkbook, type Cell, type WorkbookData } from "@/lib/finance/import/xlsx";

const HEADER = ["Date", "Account", "Category", "Subcategory", "Note", "INR", "Income/Expense", "Tag", "Description", "Amount", "Currency", "Account"];

const at = (day: number, h = 9, m = 0) => new Date(Date.UTC(2026, 7, day, h, m, 0));

function row(date: Cell, account: string, category: string, sub: string, note: string, kind: string, amount: string, extra = "", currency = "INR"): Cell[] {
  return [date, account, category, sub, note, Number(amount), kind, "", extra, amount, currency, Number(amount)];
}

const book = (...rows: Cell[][]): WorkbookData => ({ sheets: [{ name: "Money Manager", rows: [HEADER, ...rows] }] });

describe("parseMoneyManager", () => {
  it("maps columns, joins the note and description, and ignores the second Account", () => {
    const wb = book(row(at(1, 18, 15), "Cash", "🍜 Food", "Snacks", "Tea", "Expense", "17.5", "with Raj"));
    expect(detectFormat(wb)).toBe("money_manager");
    const { rows, errors } = parseMoneyManager(wb);
    expect(errors).toEqual([]);
    expect(rows).toEqual([
      {
        sheet: "Money Manager",
        rowNumber: 2,
        date: "2026-08-01",
        time: "18:15:00",
        kind: "expense",
        sourceCategory: "🍜 Food",
        sourceSubcategory: "Snacks",
        description: "Tea — with Raj",
        amountMinor: 1750,
        sourceAccount: "Cash",
        targetAccount: null,
      },
    ]);
  });

  it("reads ISO text dates as wall-clock, with no zone shift", () => {
    const { rows } = parseMoneyManager(book(row("2026-11-28T18:15:42.643Z", "Cash", "Food", "", "x", "Expense", "5")));
    expect(rows[0]).toMatchObject({ date: "2026-11-28", time: "18:15:42" });
  });

  it("turns Transfer-Out into a transfer to the account in Category", () => {
    const { rows } = parseMoneyManager(book(row(at(2), "Accounts", "Cash", "", "ATM", "Transfer-Out", "500")));
    expect(rows[0]).toMatchObject({ kind: "transfer", sourceAccount: "Accounts", targetAccount: "Cash", sourceCategory: "" });
  });

  it("drops a Transfer-In whose Transfer-Out pair is in the file", () => {
    const { rows } = parseMoneyManager(
      book(
        row(at(2), "Accounts", "Cash", "", "ATM", "Transfer-Out", "500"),
        row(at(2), "Cash", "Accounts", "", "ATM", "Transfer-In", "500"),
      ),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].sourceAccount).toBe("Accounts");
  });

  it("keeps an unpaired Transfer-In as a transfer the other way", () => {
    const { rows } = parseMoneyManager(book(row(at(2), "Cash", "Accounts", "", "ATM", "Transfer-In", "500")));
    expect(rows[0]).toMatchObject({ kind: "transfer", sourceAccount: "Accounts", targetAccount: "Cash" });
  });

  it("errors on another currency, and carries on", () => {
    const { rows, errors } = parseMoneyManager(
      book(row(at(1), "Cash", "Food", "", "a", "Expense", "5", "", "USD"), row(at(1), "Cash", "Food", "", "b", "Expense", "6")),
    );
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ rowNumber: 2, message: expect.stringContaining("Multi-currency is not supported") });
    expect(rows).toHaveLength(1);
  });
});

const fileB = join(process.cwd(), "lib/finance/__tests__/import/fixtures/money-manager.xlsx");

describe.skipIf(!existsSync(fileB))("File B", () => {
  it("reports each kind of bad row with its sheet and row number, and keeps the good ones", () => {
    const { rows, errors } = parseMoneyManager(
      book(
        row("not a date", "Cash", "Food", "", "x", "Expense", "5"),
        row(at(3), "Cash", "Food", "", "x", "Gift", "5"),
        row(at(4), "Cash", "Food", "", "x", "Expense", "abc"),
        row(at(5), "", "Food", "", "x", "Expense", "5"),
        row(at(6), "Bank", "", "", "x", "Transfer-Out", "50"),
        row(at(7), "Cash", "Food", "", "ok", "Expense", "5"),
      ),
    );
    expect(rows.map((r) => r.description)).toEqual(["ok"]);
    expect(errors.map((e) => [e.sheet, e.rowNumber])).toEqual([
      ["Money Manager", 2],
      ["Money Manager", 3],
      ["Money Manager", 4],
      ["Money Manager", 5],
      ["Money Manager", 6],
    ]);
    expect(errors[1].message).toMatch(/Income, Expense or Transfer/);
    expect(errors[4].message).toMatch(/other account/);
  });

  it("skips blank rows and marks a sheet without the header as not data", () => {
    const wb: WorkbookData = {
      sheets: [
        { name: "Money Manager", rows: [HEADER, [], row(at(1), "Cash", "Food", "", "x", "Expense", "5")] },
        { name: "Notes", rows: [["just", "a note"]] },
      ],
    };
    const parsed = parseMoneyManager(wb);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.sheets).toEqual([
      { name: "Money Manager", rowCount: 1, isData: true },
      { name: "Notes", rowCount: 0, isData: false },
    ]);
  });

  it("208 rows: 192 expense, 14 income, 2 transfers, two accounts, no errors", async () => {
    const bytes = readFileSync(fileB);
    const workbook = await readWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
    expect(detectFormat(workbook)).toBe("money_manager");
    const { rows, errors } = parseMoneyManager(workbook);
    expect(errors).toEqual([]);
    expect(rows).toHaveLength(208);
    const count = (kind: string) => rows.filter((r) => r.kind === kind).length;
    expect([count("expense"), count("income"), count("transfer")]).toEqual([192, 14, 2]);
    const dates = rows.map((r) => r.date).sort();
    expect([dates[0], dates[dates.length - 1]]).toEqual(["2026-08-01", "2026-11-28"]);
    const byAccount = (name: string) => rows.filter((r) => r.sourceAccount === name).length;
    expect([byAccount("Accounts"), byAccount("Cash")]).toEqual([146, 62]);
  });
});
