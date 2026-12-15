// Checkpoints: opening balances and adjustments (spec 12 FT-IMPORT-05).
//
// A manual "carry forward" row in a workbook is a statement of the balance on
// that day, not income (decision D3). Each one is compared with the balance
// the ledger computes at the START of its date and becomes one of:
//   opening     the account has no earlier history, so the recorded balance
//               is its opening balance
//   adjustment  the recorded and computed balances differ; one adjustment row
//               for the difference
//   matches     they agree; nothing is created
// Pure: the caller loads the existing transactions and writes the outcome.

import { effect } from "@/lib/finance/ledger";
import type { TransactionKind } from "@/lib/finance/constants";
import { CHECKPOINT_CATEGORY } from "@/lib/finance/import/mapping";
import type { SourceRow } from "@/lib/finance/import/types";
import { formatMoney } from "@/lib/finance/money";

const CHECKPOINT_DESCRIPTION = /(previous|last) month balance|carr(y|ied) forward(ed)?|remaining cash forwarded/i;

// An income row is a checkpoint when its category or its description says it
// carries a balance forward. "Shiyam balance for dinner" is not one.
export function isCheckpointRow(row: Pick<SourceRow, "kind" | "sourceCategory" | "description">): boolean {
  if (row.kind !== "income") return false;
  return CHECKPOINT_CATEGORY.test(row.sourceCategory) || CHECKPOINT_DESCRIPTION.test(row.description);
}

export type LedgerTxn = {
  date: string;
  kind: TransactionKind;
  amountMinor: number;
  accountId: string;
  toAccountId: string | null;
};

export type AccountState = {
  id: string;
  openingBalanceMinor: number;
  // Null = counted from the account's first transaction.
  openingDate: string | null;
};

export type Checkpoint = {
  // `sheet!row`, the key the Review toggle uses.
  key: string;
  accountId: string;
  date: string;
  recordedMinor: number;
};

export type CheckpointOutcome = "opening" | "adjustment" | "matches";

export type CheckpointResult = {
  key: string;
  accountId: string;
  date: string;
  recordedMinor: number;
  // The ledger's balance at the start of the date; null for an opening balance
  // (the account had no history).
  computedMinor: number | null;
  outcome: CheckpointOutcome;
  // recorded − computed: the adjustment to post (0 for matches; the opening
  // balance itself for an opening).
  differenceMinor: number;
};

function sortKey(a: { date: string }, b: { date: string }): number {
  return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
}

export function processCheckpoints(input: {
  accounts: readonly AccountState[];
  // What the database already holds, plus the rows this import will insert
  // (checkpoints themselves excluded).
  transactions: readonly LedgerTxn[];
  checkpoints: readonly Checkpoint[];
}): CheckpointResult[] {
  const state = new Map(input.accounts.map((a) => [a.id, { ...a }]));
  // Effects per account, built once.
  const effects = new Map<string, { date: string; amountMinor: number; adjustment: boolean }[]>();
  const add = (accountId: string, date: string, amountMinor: number, adjustment: boolean) => {
    const list = effects.get(accountId) ?? [];
    list.push({ date, amountMinor, adjustment });
    effects.set(accountId, list);
  };
  for (const t of input.transactions) {
    const adjustment = t.kind === "adjustment";
    add(t.accountId, t.date, effect(t.kind, t.amountMinor, "from"), adjustment);
    if (t.toAccountId) add(t.toAccountId, t.date, effect(t.kind, t.amountMinor, "to"), adjustment);
  }

  // Chronological, stable for the same day (input order).
  const ordered = input.checkpoints.map((c, i) => ({ c, i })).sort((a, b) => sortKey(a.c, b.c) || a.i - b.i);
  const results = new Map<string, CheckpointResult>();

  for (const { c } of ordered) {
    const account = state.get(c.accountId);
    if (!account) throw new RangeError(`Unknown account ${c.accountId} for checkpoint ${c.key}`);
    const history = effects.get(c.accountId) ?? [];
    const counts = (date: string) => account.openingDate === null || date >= account.openingDate;

    const hasHistory = history.some((e) => e.date < c.date && counts(e.date));
    const freshAccount = account.openingBalanceMinor === 0 && account.openingDate === null;

    if (!hasHistory && freshAccount) {
      account.openingBalanceMinor = c.recordedMinor;
      account.openingDate = c.date;
      results.set(c.key, {
        key: c.key,
        accountId: c.accountId,
        date: c.date,
        recordedMinor: c.recordedMinor,
        computedMinor: null,
        outcome: "opening",
        differenceMinor: c.recordedMinor,
      });
      continue;
    }

    // Start of the day: everything dated before it, plus the opening balance
    // when it already applies. An adjustment dated this very day also counts: a
    // balance check posts it at the start of its day, so re-importing the same
    // file finds the balance already matching instead of posting it again.
    const opening = account.openingDate === null || account.openingDate <= c.date ? account.openingBalanceMinor : 0;
    let computed = opening;
    for (const e of history) {
      if ((e.date < c.date || (e.date === c.date && e.adjustment)) && counts(e.date)) computed += e.amountMinor;
    }
    const difference = c.recordedMinor - computed;
    results.set(c.key, {
      key: c.key,
      accountId: c.accountId,
      date: c.date,
      recordedMinor: c.recordedMinor,
      computedMinor: computed,
      outcome: difference === 0 ? "matches" : "adjustment",
      differenceMinor: difference,
    });
    if (difference !== 0) add(c.accountId, c.date, difference, true);
  }
  return input.checkpoints.map((c) => results.get(c.key) as CheckpointResult);
}

export function adjustmentDescription(recordedMinor: number, computedMinor: number): string {
  return `Imported balance check: recorded ${formatMoney(recordedMinor)}, computed ${formatMoney(computedMinor)}`;
}
