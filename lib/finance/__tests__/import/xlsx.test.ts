import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { ImportError } from "@/lib/finance/import/errors";
import { readWorkbook } from "@/lib/finance/import/xlsx";

async function toBuffer(build: (wb: ExcelJS.Workbook) => void): Promise<ArrayBuffer> {
  const wb = new ExcelJS.Workbook();
  build(wb);
  const out = await wb.xlsx.writeBuffer();
  const bytes = new Uint8Array(out as ArrayBuffer);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

const arrayBuffer = (bytes: number[]): ArrayBuffer => new Uint8Array(bytes).buffer as ArrayBuffer;

async function importError(buffer: ArrayBuffer): Promise<ImportError> {
  try {
    await readWorkbook(buffer);
  } catch (error) {
    expect(error).toBeInstanceOf(ImportError);
    return error as ImportError;
  }
  throw new Error("expected an ImportError");
}

describe("readWorkbook", () => {
  it("returns sheets in order with primitive cells, keeping row numbers", async () => {
    const buffer = await toBuffer((wb) => {
      const a = wb.addWorksheet("Aug 2026");
      a.addRow(["Date", "Amount"]);
      a.addRow([]);
      a.addRow(["tea", 17.5]);
      wb.addWorksheet("Summary").addRow(["x"]);
    });
    const { sheets } = await readWorkbook(buffer);
    expect(sheets.map((s) => s.name)).toEqual(["Aug 2026", "Summary"]);
    expect(sheets[0].rows).toEqual([["Date", "Amount"], [], ["tea", 17.5]]);
  });

  it("keeps emoji, rich text and date cells", async () => {
    const buffer = await toBuffer((wb) => {
      const s = wb.addWorksheet("S");
      s.addRow(["🍜 Noodles", { richText: [{ text: "Tea " }, { text: "break" }] }, new Date(Date.UTC(2026, 7, 1, 9, 30))]);
    });
    const [row] = (await readWorkbook(buffer)).sheets[0].rows;
    expect(row[0]).toBe("🍜 Noodles");
    expect(row[1]).toBe("Tea break");
    expect((row[2] as Date).toISOString()).toBe("2026-08-01T09:30:00.000Z");
  });

  it("reads the cached value of a formula cell", async () => {
    const buffer = await toBuffer((wb) => {
      const s = wb.addWorksheet("S");
      s.addRow([2, 3, { formula: "A1+B1", result: 5 }]);
    });
    expect((await readWorkbook(buffer)).sheets[0].rows[0]).toEqual([2, 3, 5]);
  });

  it("rejects a CSV as not an xlsx", async () => {
    const csv = new TextEncoder().encode("Date,Amount\n2026-01-01,5\n").buffer as ArrayBuffer;
    expect((await importError(csv)).code).toBe("not_xlsx");
  });

  it("rejects a password-protected file (OLE container)", async () => {
    const ole = arrayBuffer([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0]);
    expect((await importError(ole)).code).toBe("encrypted");
  });

  it("rejects a corrupt zip", async () => {
    const bad = arrayBuffer([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect((await importError(bad)).code).toBe("corrupt");
  });

  it("rejects a file over the size limit", async () => {
    const big = new ArrayBuffer(FINANCE_LIMITS.importMaxBytes + 1);
    expect((await importError(big)).code).toBe("too_large");
  });

  it("rejects too many sheets", async () => {
    const buffer = await toBuffer((wb) => {
      for (let i = 0; i <= FINANCE_LIMITS.importMaxSheets; i += 1) wb.addWorksheet(`S${i}`).addRow([i]);
    });
    expect((await importError(buffer)).code).toBe("too_many_sheets");
  });
});

// The two anonymised workbooks (scripts/make-import-fixtures.ts).
const root = process.cwd();
const fileA = join(root, "lib/finance/__tests__/import/fixtures/monthly-sheets.xlsx");
const fileB = join(root, "lib/finance/__tests__/import/fixtures/money-manager.xlsx");

function load(path: string): ArrayBuffer {
  const bytes = readFileSync(path);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

describe.skipIf(!existsSync(fileA) || !existsSync(fileB))("the real workbooks", () => {
  it("File A: 21 sheets, 958 data rows", async () => {
    const { sheets } = await readWorkbook(load(fileA));
    expect(sheets).toHaveLength(21);
    const data = sheets
      .filter((s) => s.name !== "Summary")
      .reduce((sum, s) => sum + s.rows.slice(1).filter((r) => r.length > 0).length, 0);
    expect(data).toBe(958);
  });

  it("File B: 1 sheet, 208 rows", async () => {
    const { sheets } = await readWorkbook(load(fileB));
    expect(sheets).toHaveLength(1);
    expect(sheets[0].rows.slice(1).filter((r) => r.length > 0)).toHaveLength(208);
  });
});
