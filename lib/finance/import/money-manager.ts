// Adapter B (spec 12 FT-IMPORT-03): the Money Manager app export. One sheet,
// one row per transaction, columns Date | Account | Category | Subcategory |
// Note | INR | Income/Expense | Tag | Description | Amount | Currency | Account.
// The second Account column holds the amount and is ignored.

import { cellText, parseAmountMinor, parseDateCell } from "@/lib/finance/import/cells";
import { findHeader, MONEY_MANAGER_REQUIRED } from "@/lib/finance/import/detect";
import type { ParsedSource, SourceRow } from "@/lib/finance/import/types";
import type { Cell, WorkbookData } from "@/lib/finance/import/xlsx";

function isBlank(row: readonly Cell[]): boolean {
  return row.every((cell) => cell === null || (typeof cell === "string" && cell.trim() === ""));
}

type Kind = "income" | "expense" | "transfer-out" | "transfer-in";

function kindOf(raw: string): Kind | null {
  const value = raw.toLowerCase().replace(/[\s_]+/g, "-");
  if (value === "income" || value === "expense" || value === "transfer-out" || value === "transfer-in") return value;
  return null;
}

// Date, time, amount and the two accounts: how a Transfer-In finds its pair.
const pairKey = (from: string, to: string, row: Pick<SourceRow, "date" | "time" | "amountMinor">): string =>
  `${row.date}|${row.time ?? ""}|${row.amountMinor}|${from.toLowerCase()}|${to.toLowerCase()}`;

export function parseMoneyManager(workbook: WorkbookData): ParsedSource {
  const out: ParsedSource = { format: "money_manager", sheets: [], rows: [], errors: [], warnings: [], summary: [] };

  for (const sheet of workbook.sheets) {
    const header = findHeader(sheet, MONEY_MANAGER_REQUIRED);
    if (!header) {
      out.sheets.push({ name: sheet.name, rowCount: 0, isData: false });
      continue;
    }
    const { columns, rowIndex: headerRow } = header;
    const col = (name: string) => columns.get(name);
    const startCount = out.rows.length + out.errors.length;
    const transferIns: { row: SourceRow; from: string; to: string }[] = [];
    const outKeys = new Set<string>();

    for (let i = headerRow + 1; i < sheet.rows.length; i += 1) {
      const cells = sheet.rows[i];
      if (isBlank(cells)) continue;
      const rowNumber = i + 1;
      const fail = (message: string) => out.errors.push({ sheet: sheet.name, rowNumber, message });
      const at = (name: string): Cell | undefined => {
        const index = col(name);
        return index === undefined ? undefined : cells[index];
      };

      const currency = cellText(at("currency"));
      if (currency !== "" && currency.toUpperCase() !== "INR") {
        fail(`Multi-currency is not supported (${currency})`);
        continue;
      }
      const date = parseDateCell(at("date"));
      if ("error" in date) {
        fail(date.error);
        continue;
      }
      const kind = kindOf(cellText(at("incomeexpense")));
      if (!kind) {
        fail(`"${cellText(at("incomeexpense"))}" must be Income, Expense or Transfer`);
        continue;
      }
      const money = parseAmountMinor(at("amount"));
      if ("error" in money) {
        fail(money.error);
        continue;
      }
      const account = cellText(at("account"));
      if (account === "") {
        fail("The account is missing");
        continue;
      }
      const category = cellText(at("category"));
      const subcategory = cellText(at("subcategory"));
      const note = cellText(at("note"));
      const extra = cellText(at("description"));

      const row: SourceRow = {
        sheet: sheet.name,
        rowNumber,
        date: date.date,
        time: date.time,
        kind: kind === "income" ? "income" : kind === "expense" ? "expense" : "transfer",
        sourceCategory: category,
        sourceSubcategory: subcategory === "" ? null : subcategory,
        description: [note, extra].filter((part) => part !== "").join(" — "),
        amountMinor: money.minor,
        sourceAccount: account,
        targetAccount: null,
      };

      if (kind === "transfer-out" || kind === "transfer-in") {
        if (category === "") {
          fail("A transfer needs the other account in the Category column");
          continue;
        }
        row.sourceCategory = "";
        row.sourceSubcategory = null;
        if (kind === "transfer-out") {
          row.targetAccount = category;
          outKeys.add(pairKey(account, category, row));
        } else {
          // Money came into `account` from the account named in Category.
          transferIns.push({ row, from: category, to: account });
          continue;
        }
      }
      out.rows.push(row);
    }

    // A Transfer-In whose Transfer-Out is in the file is the same transfer.
    for (const { row, from, to } of transferIns) {
      if (outKeys.has(pairKey(from, to, row))) continue;
      out.rows.push({ ...row, sourceAccount: from, targetAccount: to });
    }
    out.rows.sort((a, b) => a.rowNumber - b.rowNumber);
    out.sheets.push({ name: sheet.name, rowCount: out.rows.length + out.errors.length - startCount, isData: true });
  }
  return out;
}
