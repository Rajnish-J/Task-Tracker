// Builds the anonymised import fixtures (spec 12 FT-IMPORT-09) from the two
// real workbooks at the repo root: same sheets, columns, dates, amounts and
// categories, so every number in the runbook stays assertable, but free-text
// descriptions and notes become "Item N". Descriptions that carry a balance
// forward ("Last month balance was carried forwarded") are kept, because
// checkpoint detection reads them.
//
// Run with:  npx tsx scripts/make-import-fixtures.ts
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import ExcelJS from "exceljs";

import { isCheckpointRow } from "@/lib/finance/import/checkpoints";

const out = join(process.cwd(), "lib/finance/__tests__/import/fixtures");
mkdirSync(out, { recursive: true });

async function anonymise(source: string, target: string, textColumns: number[], categoryColumn: number) {
  const bytes = readFileSync(join(process.cwd(), source));
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  let n = 0;
  for (const sheet of workbook.worksheets) {
    if (sheet.name === "Summary") continue;
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const category = String(row.getCell(categoryColumn).value ?? "");
      const keep = textColumns.some((c) =>
        isCheckpointRow({ kind: "income", sourceCategory: category, description: String(row.getCell(c).value ?? "") }),
      );
      for (const c of textColumns) {
        const cell = row.getCell(c);
        if (cell.value === null || cell.value === "" || keep) continue;
        n += 1;
        cell.value = `Item ${n}`;
      }
    });
  }
  writeFileSync(join(out, target), Buffer.from(await workbook.xlsx.writeBuffer()));
  console.log(`${target}: ${n} descriptions anonymised`);
}

async function main() {
  // Monthly sheets: Date | Type | Category | Sub Category | Description | Amount
  await anonymise("Complete_Income_Expense_Tracker_By_Month.xlsx", "monthly-sheets.xlsx", [5], 3);
  // Money Manager: Note is column 5, Description column 9, Category column 3.
  await anonymise("Money_Manager_28-11-26.xlsx", "money-manager.xlsx", [5, 9], 3);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
