// AND-SEC-08: the statements that drop every plaintext copy of a protected
// column. Built from the registry so the list can't drift from what is
// encrypted. Nothing here runs by itself: scripts/cutover-plaintext.ts applies
// it, and only after db:encrypt:verify passes and --confirm is given.
import { PROTECTED } from "./protected-columns";

// Plaintext that is not itself an encrypted column but only exists to look
// the value up: replaced by the blind-index columns.
const EXTRA_PLAINTEXT: readonly { table: string; column: string }[] = [
  { table: "FinanceAccount", column: "nameNormalized" },
  { table: "FinanceTransaction", column: "importFingerprint" },
];

export function cutoverStatements(): string[] {
  const drops = [
    ...PROTECTED.map((c) => ({ table: c.table, column: c.plain })),
    ...EXTRA_PLAINTEXT,
  ];
  return drops.map(({ table, column }) => `ALTER TABLE "${table}" DROP COLUMN IF EXISTS "${column}";`);
}
