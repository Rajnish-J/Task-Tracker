import { accountSchema, moveAccountTransactionsSchema, reconcileSchema } from "@/lib/finance/schemas";
import { describeOpeningImpact, openingDateError, openingImpact, openingMonth } from "@/lib/finance/accounts";
import { reconcileDifference } from "@/lib/finance/reconcile";
import type { AccountType } from "@/lib/finance/constants";
import { parseMoneyInput } from "@/lib/finance/money";

import { fieldErrors } from "~/lib/ui/forms";

import type { AccountRow } from "./types";

export { moveInOrder } from "@/lib/finance/accounts";

export type AccountForm = { name: string; type: AccountType; openingBalance: string; openingDate: string };

export const emptyAccountForm = (): AccountForm => ({ name: "", type: "bank", openingBalance: "", openingDate: "" });
export const accountFormFrom = (a: AccountRow): AccountForm => ({
  name: a.name, type: a.type, openingBalance: a.openingBalanceMinor ? String(a.openingBalanceMinor / 100) : "", openingDate: a.openingDate ?? "",
});

// The body POST/PATCH /finance/accounts take (icon and colour are kept as they are).
export const accountBody = (f: AccountForm, a?: AccountRow) => ({
  name: f.name, type: f.type, icon: a?.icon ?? "", color: a?.color ?? "", openingBalance: f.openingBalance, openingDate: f.openingDate,
});

export function validateAccount(f: AccountForm, a?: AccountRow): Record<string, string> {
  const { errors } = fieldErrors(accountSchema, accountBody(f, a));
  const dateError = openingDateError(f.openingDate || null, a?.firstActivityOn ?? null);
  return dateError && !errors.openingDate ? { ...errors, openingDate: dateError } : errors;
}

// What saving would do to the months, live as the person edits (FT-ACCT-02).
export function openingImpactText(f: AccountForm, a?: AccountRow): string | null {
  const typed = f.openingBalance.trim() === "" ? 0 : parseMoneyInput(f.openingBalance, { allowNegative: true });
  if (typed === null || openingDateError(f.openingDate || null, a?.firstActivityOn ?? null)) return null;
  return describeOpeningImpact(openingImpact(
    { balanceMinor: a?.openingBalanceMinor ?? 0, month: a ? openingMonth(a.openingDate, a.firstActivityOn) : null },
    { balanceMinor: typed, month: openingMonth(f.openingDate || null, a?.firstActivityOn ?? null) },
  ));
}

export const validateMove = (fromId: string, toId: string) => fieldErrors(moveAccountTransactionsSchema, { fromId, toId }).errors;

export function validateReconcile(accountId: string, onDate: string, actual: string, today: string): { errors: Record<string, string>; actualMinor: number | null } {
  const actualMinor = parseMoneyInput(actual, { allowNegative: true });
  if (actualMinor === null) return { errors: { actualBalanceMinor: "Enter the balance as an amount." }, actualMinor };
  return { errors: fieldErrors(reconcileSchema(today), { accountId, onDate, actualBalanceMinor: actualMinor }).errors, actualMinor };
}

// "Adjust by +₹250 so the balance reads ₹5,000" / "Already matches".
export function reconcilePreview(computedMinor: number, actualMinor: number) {
  return { difference: reconcileDifference(computedMinor, actualMinor) };
}

// The balance total across accounts (archived ones included), as the Overview total.
export const totalOf = (balances: Record<string, number>) => Object.values(balances).reduce((s, v) => s + v, 0);
