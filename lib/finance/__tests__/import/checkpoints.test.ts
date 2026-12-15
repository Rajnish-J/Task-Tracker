import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  adjustmentDescription,
  isCheckpointRow,
  processCheckpoints,
  type AccountState,
  type Checkpoint,
  type LedgerTxn,
} from "@/lib/finance/import/checkpoints";
import { parseMoneyManager } from "@/lib/finance/import/money-manager";
import { parseMonthlySheets } from "@/lib/finance/import/monthly-sheets";
import { sourceRowKey, type SourceRow } from "@/lib/finance/import/types";
import { readWorkbook } from "@/lib/finance/import/xlsx";

const income = (category: string, description: string) => ({ kind: "income" as const, sourceCategory: category, description });

describe("isCheckpointRow", () => {
  it("detects carry-forward categories and descriptions", () => {
    expect(isCheckpointRow(income("📅 last month salary carry forward", ""))).toBe(true);
    for (const description of [
      "Previous month balance",
      "Last month balance was carried forwarded",
      "Remaining cash forwarded",
      "Cash carry forwarded",
      "Last month Balance carry forwarded",
    ]) {
      expect(isCheckpointRow(income("Other", description))).toBe(true);
    }
  });

  it("leaves look-alikes alone", () => {
    for (const description of ["Shiyam balance for dinner", "Thug life movie sanjay balance", "Desmark app balance", "Selavuku kasu"]) {
      expect(isCheckpointRow(income("Other", description))).toBe(false);
    }
  });

  it("never flags an expense", () => {
    expect(isCheckpointRow({ kind: "expense", sourceCategory: "Other", description: "carry forward" })).toBe(false);
  });
});

const acct = (id: string, openingBalanceMinor = 0, openingDate: string | null = null): AccountState => ({ id, openingBalanceMinor, openingDate });
const txn = (date: string, kind: LedgerTxn["kind"], amountMinor: number, accountId = "bank", toAccountId: string | null = null): LedgerTxn => ({
  date,
  kind,
  amountMinor,
  accountId,
  toAccountId,
});
const cp = (key: string, date: string, recordedMinor: number, accountId = "bank"): Checkpoint => ({ key, accountId, date, recordedMinor });

describe("processCheckpoints", () => {
  it("makes an opening balance when the account has no earlier history", () => {
    const [r] = processCheckpoints({ accounts: [acct("cash")], transactions: [txn("2026-08-02", "expense", 100, "cash")], checkpoints: [cp("a", "2026-08-01", 475000, "cash")] });
    expect(r).toMatchObject({ outcome: "opening", differenceMinor: 475000, computedMinor: null });
  });

  it("matches when recorded equals computed at the start of the day", () => {
    const [r] = processCheckpoints({
      accounts: [acct("bank")],
      transactions: [txn("2024-08-01", "income", 250000), txn("2024-08-31", "expense", 192000), txn("2024-09-08", "expense", 5000)],
      checkpoints: [cp("a", "2024-09-08", 58000)],
    });
    expect(r).toMatchObject({ outcome: "matches", computedMinor: 58000, differenceMinor: 0 });
  });

  it("posts an adjustment for the difference, positive or negative", () => {
    const txns = [txn("2025-06-01", "income", 100000)];
    const [down, up] = [
      processCheckpoints({ accounts: [acct("bank")], transactions: txns, checkpoints: [cp("a", "2025-07-01", 75000)] })[0],
      processCheckpoints({ accounts: [acct("bank")], transactions: txns, checkpoints: [cp("a", "2025-07-01", 150000)] })[0],
    ];
    expect(down).toMatchObject({ outcome: "adjustment", computedMinor: 100000, differenceMinor: -25000 });
    expect(up).toMatchObject({ outcome: "adjustment", differenceMinor: 50000 });
  });

  it("treats an account with a non-zero opening balance as adjustment, not opening", () => {
    const [r] = processCheckpoints({ accounts: [acct("bank", 10000, "2026-01-01")], transactions: [], checkpoints: [cp("a", "2026-08-01", 30000)] });
    expect(r).toMatchObject({ outcome: "adjustment", computedMinor: 10000, differenceMinor: 20000 });
  });

  it("counts an earlier checkpoint's adjustment toward the next one", () => {
    const results = processCheckpoints({
      accounts: [acct("bank")],
      transactions: [txn("2025-06-01", "income", 100000)],
      checkpoints: [cp("a", "2025-07-01", 75000), cp("b", "2025-08-01", 75000)],
    });
    expect(results.map((r) => r.outcome)).toEqual(["adjustment", "matches"]);
  });

  it("counts an opening balance set by an earlier checkpoint", () => {
    const results = processCheckpoints({
      accounts: [acct("cash")],
      transactions: [txn("2026-08-05", "expense", 1000, "cash")],
      checkpoints: [cp("a", "2026-08-01", 5000, "cash"), cp("b", "2026-08-10", 4000, "cash")],
    });
    expect(results.map((r) => r.outcome)).toEqual(["opening", "matches"]);
  });

  it("processes checkpoints on one day for different accounts independently", () => {
    const results = processCheckpoints({
      accounts: [acct("bank"), acct("cash")],
      transactions: [txn("2026-07-31", "income", 100, "bank")],
      checkpoints: [cp("bank", "2026-08-01", 5000, "bank"), cp("cash", "2026-08-01", 7000, "cash")],
    });
    expect(results.map((r) => r.outcome)).toEqual(["adjustment", "opening"]);
  });

  it("moves a transfer's effect to both accounts", () => {
    const [r] = processCheckpoints({
      accounts: [acct("bank", 100000, "2026-01-01"), acct("cash")],
      transactions: [txn("2026-02-01", "transfer", 30000, "bank", "cash")],
      checkpoints: [cp("c", "2026-03-01", 30000, "cash")],
    });
    expect(r.outcome).toBe("matches");
  });

  it("writes the description the spec asks for", () => {
    expect(adjustmentDescription(75000, 100000)).toBe("Imported balance check: recorded ₹750, computed ₹1,000");
  });
});

const root = process.cwd();
const fileA = join(root, "lib/finance/__tests__/import/fixtures/monthly-sheets.xlsx");
const fileB = join(root, "lib/finance/__tests__/import/fixtures/money-manager.xlsx");

async function load(path: string) {
  const bytes = readFileSync(path);
  return readWorkbook(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
}

const toTxn = (row: SourceRow, accountOf: (name: string | null) => string): LedgerTxn => ({
  date: row.date,
  kind: row.kind,
  amountMinor: row.amountMinor,
  accountId: accountOf(row.sourceAccount),
  toAccountId: row.targetAccount ? accountOf(row.targetAccount) : null,
});

describe.skipIf(!existsSync(fileA) || !existsSync(fileB))("the real workbooks (FT-IMPORT-09 runbook)", () => {
  const bankOrCash = (name: string | null) => (name?.toLowerCase() === "cash" ? "cash" : "bank");

  it("File A (Aug 2026 sheet excluded): 4 checkpoints, 952 new rows, the listed outcomes", async () => {
    const rows = parseMonthlySheets(await load(fileA)).rows.filter((r) => r.sheet !== "Aug 2026");
    expect(rows).toHaveLength(956);
    const checkpoints = rows.filter(isCheckpointRow);
    const normal = rows.filter((r) => !isCheckpointRow(r));
    expect(checkpoints).toHaveLength(4);
    expect(normal).toHaveLength(952);
    expect([normal.filter((r) => r.kind === "expense").length, normal.filter((r) => r.kind === "income").length]).toEqual([913, 39]);

    const results = processCheckpoints({
      accounts: [acct("bank")],
      transactions: normal.map((r) => toTxn(r, bankOrCash)),
      checkpoints: checkpoints.map((r) => cp(sourceRowKey(r), r.date, r.amountMinor)),
    });
    const byDate = Object.fromEntries(results.map((r) => [r.date, r]));
    expect(byDate["2024-09-08"]).toMatchObject({ outcome: "matches", computedMinor: 58000 });
    expect(byDate["2025-07-01"]).toMatchObject({ outcome: "adjustment", computedMinor: 1359450, differenceMinor: -1284450 });
    expect(byDate["2026-01-01"]).toMatchObject({ outcome: "adjustment", computedMinor: 1698400, differenceMinor: -1498400 });
    expect(byDate["2026-07-01"]).toMatchObject({ outcome: "adjustment", computedMinor: 166100, differenceMinor: 73300 });
  });

  it("File B after File A: Cash opening ₹4,750, Bank adjustment +₹95,943", async () => {
    const a = parseMonthlySheets(await load(fileA)).rows.filter((r) => r.sheet !== "Aug 2026");
    const b = parseMoneyManager(await load(fileB)).rows;
    const aNormal = a.filter((r) => !isCheckpointRow(r));
    const aResults = processCheckpoints({
      accounts: [acct("bank"), acct("cash")],
      transactions: aNormal.map((r) => toTxn(r, bankOrCash)),
      checkpoints: a.filter(isCheckpointRow).map((r) => cp(sourceRowKey(r), r.date, r.amountMinor)),
    });
    const adjustments: LedgerTxn[] = aResults
      .filter((r) => r.outcome === "adjustment")
      .map((r) => txn(r.date, "adjustment", r.differenceMinor, r.accountId));

    const bCheckpoints = b.filter(isCheckpointRow);
    expect(bCheckpoints).toHaveLength(2);
    const bNormal = b.filter((r) => !isCheckpointRow(r));
    expect(bNormal).toHaveLength(206);
    const results = processCheckpoints({
      accounts: [acct("bank"), acct("cash")],
      transactions: [...aNormal.map((r) => toTxn(r, bankOrCash)), ...adjustments, ...bNormal.map((r) => toTxn(r, bankOrCash))],
      checkpoints: bCheckpoints.map((r) => cp(sourceRowKey(r), r.date, r.amountMinor, bankOrCash(r.sourceAccount))),
    });
    const cash = results.find((r) => r.accountId === "cash")!;
    const bank = results.find((r) => r.accountId === "bank")!;
    expect(cash).toMatchObject({ outcome: "opening", differenceMinor: 475000, date: "2026-08-01" });
    expect(bank).toMatchObject({ outcome: "adjustment", computedMinor: -1224600, differenceMinor: 9594300 });
  });
});
