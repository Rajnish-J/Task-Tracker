// Registry of every encrypted column (AND-SEC-02 onward). The verify, backfill
// and security-scan scripts all read this one list, so a column is protected
// by adding it here. `column` is the encrypted column that holds `enc1:` values.
export type ProtectedColumn = {
  table: string; // SQL table name, e.g. "FinanceTransaction"
  column: string; // encrypted column, e.g. "descriptionEnc"
};

export const PROTECTED_COLUMNS: readonly ProtectedColumn[] = [];
