// The import plan (spec 12 FT-IMPORT-07): everything preview shows and commit
// writes, computed by one pure function from the re-parsed file, the user's
// decisions and what the database already holds. Preview and commit both call
// it, so what you review is exactly what is inserted.

import type { CategoryKind, TransactionKind } from "@/lib/finance/constants";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import {
  adjustmentDescription,
  isCheckpointRow,
  processCheckpoints,
  type AccountState,
  type Checkpoint,
  type CheckpointResult,
  type LedgerTxn,
} from "@/lib/finance/import/checkpoints";
import { CREATE_ACCOUNT, type ImportDecisions } from "@/lib/finance/import/decisions";
import { assignFingerprints, classifyDuplicates, type ExistingTxn } from "@/lib/finance/import/duplicates";
import {
  checkMappingChoice,
  mappingKeyId,
  mappingKeyOf,
  resolveAccounts,
  resolveMappings,
  type MappingChoice,
  type MappingContext,
  type MappingKey,
  type MappingOrigin,
} from "@/lib/finance/import/mapping";
import { sourceRowKey, type ParsedSource, type RowIssue, type SourceRow } from "@/lib/finance/import/types";
import { normalizeFinanceName } from "@/lib/finance/text";

export type PlanAccount = AccountState & { name: string };

export type ExistingTransaction = ExistingTxn & { toAccountId: string | null; fingerprint: string | null };

export type PlanInput = {
  parsed: ParsedSource;
  decisions: ImportDecisions;
  accounts: readonly PlanAccount[];
  mapping: MappingContext;
  existing: readonly ExistingTransaction[];
  // Commit only: the ids to give accounts being created, by normalized source
  // name. Fingerprints use account ids, so they must be the final ones. Preview
  // leaves this out and uses a temporary "new:" id.
  newAccountIds?: Readonly<Record<string, string>>;
  // Maps a computed fingerprint to the form stored on existing rows. Stored
  // fingerprints are per-user HMACs (AND-SEC-04), so the comparison happens in
  // that form; the plain fingerprint is only ever held in memory.
  fingerprintKey?: (fingerprint: string) => string;
};

export type RowStatus = "new" | "checkpoint" | "possible_duplicate" | "already_imported" | "error" | "blocked";

export type PlanRow = {
  key: string;
  source: SourceRow;
  status: RowStatus;
  // Whether it will be written (a checkpoint counts when its outcome is).
  included: boolean;
  accountId: string | null;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  mappingOrigin: MappingOrigin | null;
  fingerprint: string | null;
  // Error or blocker text.
  message: string | null;
  match: ExistingTxn | null;
  checkpoint: CheckpointResult | null;
};

export type PlannedTransaction = {
  rowKey: string;
  date: string;
  time: string | null;
  kind: TransactionKind;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  amountMinor: number;
  description: string;
  fingerprint: string | null;
};

export type PlannedOpening = { accountId: string; balanceMinor: number; date: string; rowKey: string };

export type PlanCounts = {
  considered: number;
  newRows: number;
  checkpoints: number;
  openings: number;
  adjustments: number;
  matches: number;
  alreadyImported: number;
  possibleDuplicates: number;
  excluded: number;
  errors: number;
  blocked: number;
};

export type MonthTotals = { month: string; incomeMinor: number; spentMinor: number };

export type Plan = {
  rows: PlanRow[];
  transactions: PlannedTransaction[];
  adjustments: PlannedTransaction[];
  openings: PlannedOpening[];
  counts: PlanCounts;
  months: MonthTotals[];
  // What stops a commit: unmapped categories or accounts, no default account.
  blockers: string[];
  // The mappings the included rows used, saved on commit.
  mappingsUsed: { key: MappingKey; choice: MappingChoice }[];
  // Accounts to create first (their temporary ids start with "new:").
  newAccounts: { tempId: string; name: string }[];
  errors: RowIssue[];
};

export const NEW_ACCOUNT_PREFIX = "new:";

function inRange(row: SourceRow, options: ImportDecisions["options"]): boolean {
  if (options.from && row.date < options.from) return false;
  if (options.to && row.date > options.to) return false;
  return true;
}

export function buildPlan(input: PlanInput): Plan {
  const { parsed, decisions } = input;
  const options = decisions.options;
  const sheets = new Set(options.sheets);
  const asIncome = new Set(decisions.asIncome);

  // --- Accounts, including ones the user asked to create ---------------------
  const accounts: PlanAccount[] = [...input.accounts];
  const newAccounts: Plan["newAccounts"] = [];
  const sourceRows = parsed.rows.filter((row) => sheets.has(row.sheet) && inRange(row, options));
  const issues = parsed.errors.filter((e) => sheets.has(e.sheet));

  const sourceAccountNames = new Map<string, string>();
  for (const row of sourceRows) {
    for (const name of [row.sourceAccount, row.targetAccount]) {
      if (name) sourceAccountNames.set(normalizeFinanceName(name), name);
    }
  }
  const resolvedAccounts = resolveAccounts([...sourceAccountNames.values()], input.accounts);
  const accountFor = new Map<string, string | null>();
  const blockers: string[] = [];
  for (const resolved of resolvedAccounts) {
    const normal = normalizeFinanceName(resolved.source);
    const chosen = decisions.accounts[normal];
    let id: string | null = null;
    const sameName = input.accounts.find((a) => normalizeFinanceName(a.name) === normal);
    if (chosen === CREATE_ACCOUNT && sameName) {
      // "Create" for a name the user already has (a stale choice, or a second
      // import): use that account, never a duplicate.
      id = sameName.id;
    } else if (chosen === CREATE_ACCOUNT) {
      id = input.newAccountIds?.[normal] ?? `${NEW_ACCOUNT_PREFIX}${normal}`;
      accounts.push({ id, name: resolved.source, openingBalanceMinor: 0, openingDate: null });
      newAccounts.push({ tempId: id, name: resolved.source });
    } else if (chosen && accounts.some((a) => a.id === chosen)) {
      id = chosen;
    } else {
      id = resolved.accountId;
    }
    accountFor.set(normal, id);
    if (id === null) blockers.push(`Choose an account for "${resolved.source}"`);
  }
  const defaultAccount = options.defaultAccountId && accounts.some((a) => a.id === options.defaultAccountId) ? options.defaultAccountId : null;
  const needsDefault = sourceRows.some((row) => row.sourceAccount === null);
  if (needsDefault && !defaultAccount) blockers.push("Choose a default account");

  const accountOf = (name: string | null): string | null =>
    name === null ? defaultAccount : (accountFor.get(normalizeFinanceName(name)) ?? null);

  // --- Category mapping ------------------------------------------------------
  const keys = new Map<string, MappingKey>();
  for (const row of sourceRows) {
    const key = mappingKeyOf(row);
    if (key) keys.set(mappingKeyId(key), key);
  }
  const resolvedKeys = new Map(resolveMappings([...keys.values()], input.mapping).map((r) => [mappingKeyId(r.key), r]));
  const otherIncome = resolveMappings([{ kind: "income", category: "other income", subcategory: "" }], input.mapping)[0];

  type Target = { choice: MappingChoice | null; origin: MappingOrigin; problem: string | null };
  const targetFor = (row: SourceRow, treatAsIncome: boolean): Target => {
    const key = mappingKeyOf(row);
    if (!key) return { choice: null, origin: "default", problem: null };
    const id = mappingKeyId(key);
    const picked = decisions.categories[id];
    if (picked) {
      const problem = checkMappingChoice(key.kind as CategoryKind, picked, input.mapping.categories);
      return { choice: problem ? null : picked, origin: "saved", problem };
    }
    const resolved = resolvedKeys.get(id);
    if (!resolved) return { choice: null, origin: "unmapped", problem: null };
    if (resolved.origin === "checkpoint" && treatAsIncome) {
      return otherIncome.categoryId
        ? { choice: { categoryId: otherIncome.categoryId, subcategoryId: otherIncome.subcategoryId }, origin: "name", problem: null }
        : { choice: null, origin: "unmapped", problem: null };
    }
    if (resolved.categoryId === null) return { choice: null, origin: resolved.origin, problem: null };
    return { choice: { categoryId: resolved.categoryId, subcategoryId: resolved.subcategoryId }, origin: resolved.origin, problem: null };
  };

  // --- Classify each row -----------------------------------------------------
  const rows: PlanRow[] = [];
  const unmappedKeys = new Set<string>();
  const forFingerprint: { row: PlanRow; txn: PlannedTransaction }[] = [];

  for (const source of sourceRows) {
    const key = sourceRowKey(source);
    const base: PlanRow = {
      key,
      source,
      status: "new",
      included: true,
      accountId: accountOf(source.sourceAccount),
      toAccountId: source.targetAccount ? accountOf(source.targetAccount) : null,
      categoryId: null,
      subcategoryId: null,
      mappingOrigin: null,
      fingerprint: null,
      message: null,
      match: null,
      checkpoint: null,
    };
    const checkpoint = isCheckpointRow(source) && !asIncome.has(key);

    if (base.accountId === null || (source.targetAccount && base.toAccountId === null)) {
      rows.push({ ...base, status: "blocked", included: false, message: "The account isn't mapped" });
      continue;
    }
    if (source.kind === "transfer" && base.accountId === base.toAccountId) {
      rows.push({ ...base, status: "error", included: false, message: "A transfer needs two different accounts" });
      continue;
    }
    if (checkpoint) {
      rows.push({ ...base, status: "checkpoint", included: decisions.include[key] !== false });
      continue;
    }

    const target = targetFor(source, isCheckpointRow(source));
    base.mappingOrigin = target.origin;
    if (target.problem) {
      rows.push({ ...base, status: "error", included: false, message: target.problem });
      continue;
    }
    if (source.kind !== "transfer") {
      if (!target.choice) {
        const k = mappingKeyOf(source) as MappingKey;
        unmappedKeys.add(mappingKeyId(k));
        rows.push({ ...base, status: "blocked", included: false, message: "The category isn't mapped" });
        continue;
      }
      base.categoryId = target.choice.categoryId;
      base.subcategoryId = target.choice.subcategoryId;
    }

    const txn: PlannedTransaction = {
      rowKey: key,
      date: source.date,
      time: source.time,
      kind: source.kind,
      accountId: base.accountId,
      toAccountId: base.toAccountId,
      categoryId: base.categoryId,
      subcategoryId: base.subcategoryId,
      amountMinor: source.amountMinor,
      description: source.description.slice(0, FINANCE_LIMITS.maxDescription),
      fingerprint: null,
    };
    rows.push(base);
    forFingerprint.push({ row: base, txn });
  }
  if (unmappedKeys.size > 0) blockers.push(`${unmappedKeys.size} categor${unmappedKeys.size === 1 ? "y isn't" : "ies aren't"} mapped`);

  // --- Fingerprints and duplicates ------------------------------------------
  const fingerprintInputs = forFingerprint.map(({ txn }) => ({
    date: txn.date,
    kind: txn.kind,
    amountMinor: txn.amountMinor,
    accountId: txn.accountId,
    toAccountId: txn.toAccountId,
    description: txn.description,
  }));
  const fingerprints = assignFingerprints(fingerprintInputs);
  const statuses = classifyDuplicates({
    rows: fingerprintInputs,
    fingerprints: fingerprints.map(input.fingerprintKey ?? ((f) => f)),
    knownFingerprints: new Set(input.existing.map((e) => e.fingerprint).filter((f): f is string => f !== null)),
    existing: input.existing,
  });
  const planned: PlannedTransaction[] = [];
  forFingerprint.forEach(({ row, txn }, i) => {
    txn.fingerprint = fingerprints[i];
    row.fingerprint = fingerprints[i];
    const status = statuses[i];
    const toggle = decisions.include[row.key];
    if (status.status === "already_imported") {
      row.status = "already_imported";
      row.included = false;
    } else if (status.status === "possible_duplicate") {
      row.status = "possible_duplicate";
      row.match = status.match;
      row.included = toggle === true;
    } else {
      row.included = toggle !== false;
    }
    if (row.included) planned.push(txn);
  });

  // --- Checkpoints -----------------------------------------------------------
  const checkpointRows = rows.filter((r) => r.status === "checkpoint" && r.included);
  const checkpoints: Checkpoint[] = checkpointRows.map((r) => ({
    key: r.key,
    accountId: r.accountId as string,
    date: r.source.date,
    recordedMinor: r.source.amountMinor,
  }));
  const ledger: LedgerTxn[] = [
    ...input.existing.map((e) => ({ date: e.date, kind: e.kind, amountMinor: e.amountMinor, accountId: e.accountId, toAccountId: e.toAccountId })),
    ...planned.map((t) => ({ date: t.date, kind: t.kind, amountMinor: t.amountMinor, accountId: t.accountId, toAccountId: t.toAccountId })),
  ];
  const results = processCheckpoints({ accounts, transactions: ledger, checkpoints });
  const resultByKey = new Map(results.map((r) => [r.key, r]));
  const adjustments: PlannedTransaction[] = [];
  const openings: PlannedOpening[] = [];
  for (const row of checkpointRows) {
    const result = resultByKey.get(row.key) as CheckpointResult;
    row.checkpoint = result;
    if (result.outcome === "opening") {
      openings.push({ accountId: result.accountId, balanceMinor: result.differenceMinor, date: result.date, rowKey: row.key });
    } else if (result.outcome === "adjustment") {
      adjustments.push({
        rowKey: row.key,
        date: result.date,
        time: null,
        kind: "adjustment",
        accountId: result.accountId,
        toAccountId: null,
        categoryId: null,
        subcategoryId: null,
        amountMinor: result.differenceMinor,
        description: adjustmentDescription(result.recordedMinor, result.computedMinor as number),
        fingerprint: null,
      });
    }
  }

  // --- Totals ----------------------------------------------------------------
  const months = new Map<string, MonthTotals>();
  for (const t of planned) {
    if (t.kind !== "income" && t.kind !== "expense") continue;
    const month = t.date.slice(0, 7);
    const entry = months.get(month) ?? { month, incomeMinor: 0, spentMinor: 0 };
    if (t.kind === "income") entry.incomeMinor += t.amountMinor;
    else entry.spentMinor += t.amountMinor;
    months.set(month, entry);
  }

  const count = (status: RowStatus) => rows.filter((r) => r.status === status).length;
  const rowErrors: RowIssue[] = [
    ...issues,
    ...rows.filter((r) => r.status === "error").map((r) => ({ sheet: r.source.sheet, rowNumber: r.source.rowNumber, message: r.message ?? "Invalid row" })),
  ];

  const mappingsUsed = new Map<string, { key: MappingKey; choice: MappingChoice }>();
  for (const row of rows) {
    if (!row.included || row.status === "checkpoint" || row.categoryId === null) continue;
    const key = mappingKeyOf(row.source);
    if (key) mappingsUsed.set(mappingKeyId(key), { key, choice: { categoryId: row.categoryId, subcategoryId: row.subcategoryId } });
  }

  return {
    rows,
    transactions: planned,
    adjustments,
    openings,
    counts: {
      considered: rows.length + issues.length,
      newRows: planned.length,
      checkpoints: checkpointRows.length,
      openings: openings.length,
      adjustments: adjustments.length,
      matches: results.filter((r) => r.outcome === "matches").length,
      alreadyImported: count("already_imported"),
      possibleDuplicates: count("possible_duplicate"),
      excluded: rows.filter((r) => !r.included && (r.status === "new" || r.status === "possible_duplicate" || r.status === "checkpoint")).length,
      errors: rowErrors.length,
      blocked: count("blocked"),
    },
    months: [...months.values()].sort((a, b) => a.month.localeCompare(b.month)),
    blockers,
    mappingsUsed: [...mappingsUsed.values()],
    newAccounts,
    errors: rowErrors,
  };
}
