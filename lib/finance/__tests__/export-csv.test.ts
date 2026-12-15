import { describe, expect, it } from "vitest";

import { buildCsv, csvRow, csvText, CSV_HEADER } from "@/lib/finance/export-csv";
import type { ExportRow } from "@/lib/finance/export-format";

const row = (patch: Partial<ExportRow> = {}): ExportRow => ({
  date: "2026-11-11",
  kind: "expense",
  account: "Cash",
  toAccount: null,
  category: "Food & Dining",
  subcategory: "Snacks",
  description: "Tea",
  amountMinor: 1750,
  ...patch,
});

describe("csvText", () => {
  it("leaves plain text alone and empties null", () => {
    expect(csvText("Tea")).toBe("Tea");
    expect(csvText(null)).toBe("");
    expect(csvText("")).toBe("");
  });

  it("quotes commas, quotes and newlines (RFC 4180)", () => {
    expect(csvText("Tea, biscuits")).toBe('"Tea, biscuits"');
    expect(csvText('say "hi"')).toBe('"say ""hi"""');
    expect(csvText("two\nlines")).toBe('"two\nlines"');
  });

  it("prefixes a leading = + - @ so a spreadsheet doesn't run it", () => {
    expect(csvText("=SUM(A1:A9)")).toBe("'=SUM(A1:A9)");
    expect(csvText("+91 98765")).toBe("'+91 98765");
    expect(csvText("-5 refund")).toBe("'-5 refund");
    expect(csvText("@home")).toBe("'@home");
    expect(csvText("a=b")).toBe("a=b");
  });

  it("keeps emoji as they are", () => {
    expect(csvText("🍜 Noodles")).toBe("🍜 Noodles");
  });
});

describe("csvRow", () => {
  it("writes an expense as a negative decimal number", () => {
    expect(csvRow(row())).toBe("2026-11-11,expense,Cash,,Food & Dining,Snacks,Tea,-17.50");
  });

  it("writes income as positive and never guards the amount", () => {
    expect(csvRow(row({ kind: "income", category: "Salary", subcategory: null, description: null, amountMinor: 70_792_00 }))).toBe(
      "2026-11-11,income,Cash,,Salary,,,70792.00",
    );
  });

  it("writes a transfer as negative with both accounts", () => {
    expect(csvRow(row({ kind: "transfer", account: "Bank", toAccount: "Cash", category: null, subcategory: null, amountMinor: 500_00 }))).toBe(
      "2026-11-11,transfer,Bank,Cash,,,Tea,-500.00",
    );
  });

  it("keeps an adjustment's own sign", () => {
    expect(csvRow(row({ kind: "adjustment", amountMinor: -12_844_50 })).endsWith(",-12844.50")).toBe(true);
  });

  it("guards a formula in the description", () => {
    expect(csvRow(row({ description: "=1+1" }))).toContain(",'=1+1,");
  });
});

describe("buildCsv", () => {
  it("starts with a BOM and the header, and ends each line with CRLF", () => {
    const text = buildCsv([row()]);
    expect(text.charCodeAt(0)).toBe(0xfeff);
    expect(text.slice(1).split("\r\n")[0]).toBe(CSV_HEADER.join(","));
    expect(text.endsWith("\r\n")).toBe(true);
    expect(text.split("\r\n")).toHaveLength(3);
  });

  it("is just a header with no rows", () => {
    expect(buildCsv([])).toBe(`\uFEFF${CSV_HEADER.join(",")}\r\n`);
  });
});
