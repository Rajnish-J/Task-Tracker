// Reading finance rows whose sensitive fields are stored encrypted beside the
// plaintext column (AND-SEC-03/04): every opener prefers the ciphertext and
// falls back to the plaintext column for rows not yet backfilled.
import type { FieldCipher } from "@/lib/security/cipher";

export const TXN = "FinanceTransaction";
export const RULE = "FinanceRecurringRule";
export const ACCOUNT = "FinanceAccount";
export const BATCH = "FinanceImportBatch";

export function openAccountRow<
  T extends {
    name: string;
    nameEnc: string | null;
    openingBalanceMinor: number;
    openingBalanceMinorEnc: string | null;
  },
>(c: FieldCipher, row: T): T {
  return {
    ...row,
    name: c.openText(ACCOUNT, "name", row.nameEnc, row.name) ?? row.name,
    openingBalanceMinor:
      c.openNumber(ACCOUNT, "openingBalanceMinor", row.openingBalanceMinorEnc, row.openingBalanceMinor) ?? row.openingBalanceMinor,
  };
}

export const openDescriptionOf = (c: FieldCipher, table: string, row: { description: string | null; descriptionEnc: string | null }) =>
  c.openText(table, "description", row.descriptionEnc, row.description);

/** Account order: the user's sortOrder, then name (the SQL ORDER BY name can't see ciphertext). */
export const byAccountOrder = (a: { sortOrder: number; name: string }, b: { sortOrder: number; name: string }) =>
  a.sortOrder - b.sortOrder || a.name.localeCompare(b.name);
