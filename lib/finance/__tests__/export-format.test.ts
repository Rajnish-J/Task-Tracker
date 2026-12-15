import { describe, expect, it } from "vitest";

import {
  accountLabel,
  exportFileName,
  minorToDecimal,
  monthSheetName,
  parseExportRequest,
  signedAmountMinor,
  uniqueSheetName,
} from "@/lib/finance/export-format";

describe("signedAmountMinor", () => {
  it("is negative for expense and transfer, positive for income, as stored for an adjustment", () => {
    expect(signedAmountMinor({ kind: "expense", amountMinor: 1750 })).toBe(-1750);
    expect(signedAmountMinor({ kind: "transfer", amountMinor: 500 })).toBe(-500);
    expect(signedAmountMinor({ kind: "income", amountMinor: 70_792_00 })).toBe(70_792_00);
    expect(signedAmountMinor({ kind: "adjustment", amountMinor: -12_844_50 })).toBe(-12_844_50);
  });
});

describe("minorToDecimal", () => {
  it("prints rupees and paise", () => {
    expect(minorToDecimal(123456)).toBe("1234.56");
    expect(minorToDecimal(1750)).toBe("17.50");
    expect(minorToDecimal(-50)).toBe("-0.50");
    expect(minorToDecimal(0)).toBe("0.00");
  });
});

describe("accountLabel", () => {
  it("joins the two sides of a transfer", () => {
    expect(accountLabel({ kind: "transfer", account: "Bank", toAccount: "Cash" })).toBe("Bank → Cash");
    expect(accountLabel({ kind: "expense", account: "Bank", toAccount: null })).toBe("Bank");
  });
});

describe("sheet names", () => {
  it("names a month like Nov 2026", () => {
    expect(monthSheetName("2026-11", new Set())).toBe("Nov 2026");
  });

  it("keeps names unique, case-insensitively", () => {
    const used = new Set<string>();
    expect(uniqueSheetName("Summary", used)).toBe("Summary");
    expect(uniqueSheetName("summary", used)).toBe("summary (2)");
    expect(uniqueSheetName("SUMMARY", used)).toBe("SUMMARY (3)");
  });

  it("stays within 31 characters and drops forbidden characters", () => {
    const name = uniqueSheetName("A/very:long[name]*that?goes\\on and on and on forever", new Set());
    expect(name.length).toBeLessThanOrEqual(31);
    expect(name).not.toMatch(/[\\/?*[\]:]/);
    const used = new Set<string>();
    const first = uniqueSheetName("x".repeat(40), used);
    const second = uniqueSheetName("x".repeat(40), used);
    expect(first.length).toBe(31);
    expect(second.length).toBeLessThanOrEqual(31);
    expect(second).not.toBe(first);
  });
});

describe("parseExportRequest", () => {
  const bounds = { today: "2026-12-15", start: "2024-08" as const };
  const parse = (query: string) => parseExportRequest(new URLSearchParams(query), bounds);

  it("defaults to Excel, the whole history, this month and every account", () => {
    expect(parse("")).toEqual({ ok: true, value: { format: "xlsx", from: "2024-08", to: "2026-12", accountIds: [] } });
  });

  it("reads the format, months and repeated accounts", () => {
    expect(parse("format=csv&from=2026-01&to=2026-03&account=a1&account=b2&account=a1")).toEqual({
      ok: true,
      value: { format: "csv", from: "2026-01", to: "2026-03", accountIds: ["a1", "b2"] },
    });
  });

  it("holds a future end month at this month", () => {
    const result = parse("to=2027-05");
    expect(result.ok && result.value.to).toBe("2026-12");
  });

  it("refuses a bad format, a bad month and a backwards range", () => {
    expect(parse("format=pdf").ok).toBe(false);
    expect(parse("from=2026-13").ok).toBe(false);
    expect(parse("to=soon").ok).toBe(false);
    expect(parse("from=2026-05&to=2026-02").ok).toBe(false);
  });
});

describe("exportFileName", () => {
  it("names one month or a range", () => {
    expect(exportFileName({ format: "xlsx", from: "2026-11", to: "2026-11" })).toBe("finance-2026-11.xlsx");
    expect(exportFileName({ format: "csv", from: "2024-08", to: "2026-11" })).toBe("finance-2024-08-to-2026-11.csv");
  });
});
