import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPE_VALUES, type AccountType } from "@/lib/finance/constants";
import { completeSetupSchema, SETUP_MAX_ACCOUNTS } from "@/lib/finance/schemas";

import { fieldErrors } from "~/lib/ui/forms";

import type { SetupCategory } from "./types";

export { SETUP_MAX_ACCOUNTS };
export const ACCOUNT_TYPE_OPTIONS = ACCOUNT_TYPE_VALUES.map((value) => ({ value, label: ACCOUNT_TYPE_LABELS[value] }));

export type SetupRow = { id: number; name: string; type: AccountType; openingBalance: string; openingDate: string };

// The same two starter accounts the web wizard offers.
export const starterRows = (today: string): SetupRow[] => {
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  return [
    { id: 1, name: "Bank", type: "bank", openingBalance: "", openingDate: firstOfMonth },
    { id: 2, name: "Cash", type: "cash", openingBalance: "", openingDate: firstOfMonth },
  ];
};

export type SetupInput = { mode: "fresh" | "import"; rows: SetupRow[]; defaultId: number; dropped: ReadonlySet<string>; categories: SetupCategory[] };

// The body POST /finance/setup takes: what the web's wizard sends to its server action.
export function setupBody({ mode, rows, defaultId, dropped, categories }: SetupInput) {
  return {
    mode,
    accounts: rows.map(({ name, type, openingBalance, openingDate }) => ({ name, type, openingBalance, openingDate })),
    defaultIndex: Math.max(0, rows.findIndex((r) => r.id === defaultId)),
    categoryKeys: categories.filter((c) => !dropped.has(c.key)).map((c) => c.key),
  };
}

// Accounts-step check with the web's schema; the first message wins, like the web's banner.
export function validateAccounts(input: SetupInput): string | null {
  const { errors } = fieldErrors(completeSetupSchema, setupBody({ ...input, mode: "fresh" }));
  return Object.values(errors)[0] ?? null;
}
