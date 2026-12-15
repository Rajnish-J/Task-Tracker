// What the wizard sends to the server (spec 12). The server never trusts
// client-sent rows: preview and commit both re-parse the uploaded file, and the
// client sends only these decisions, keyed by `sheet!row` and by mapping key.
// Client-safe: types and constants only.

import type { MappingChoice } from "@/lib/finance/import/mapping";

// A source account the user wants created, in ImportDecisions.accounts.
export const CREATE_ACCOUNT = "create";

export type ImportOptions = {
  // Names of the data sheets to include.
  sheets: string[];
  // Inclusive date range; null = open.
  from: string | null;
  to: string | null;
  // The account for files without an account column.
  defaultAccountId: string | null;
};

export type ImportDecisions = {
  options: ImportOptions;
  // Chosen category per mapping key id (mappingKeyId), over the suggestion.
  categories: Record<string, MappingChoice>;
  // Normalized source account name → an account id, or CREATE_ACCOUNT.
  accounts: Record<string, string>;
  // Explicit include toggle per `sheet!row`; absent = the row's default.
  include: Record<string, boolean>;
  // Checkpoint rows to import as ordinary income instead.
  asIncome: string[];
};

export const emptyDecisions = (): ImportDecisions => ({
  options: { sheets: [], from: null, to: null, defaultAccountId: null },
  categories: {},
  accounts: {},
  include: {},
  asIncome: [],
});
