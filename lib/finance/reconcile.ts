// Reconcile-to-actual maths (spec 3 FT-LEDGER-04). Pure, so the dialog, the
// mutation and the tests share it.
//
// "My Bank actually holds ₹50,000 on <date>" compares against the computed
// balance at the END of that date (every transaction dated on or before it),
// and the difference is posted as one `adjustment` dated that day. Afterwards
// the account's balance on that date equals the entered value exactly.
// Adjustments move the balance only: they are never income or spend.

import { FINANCE_LIMITS } from "@/lib/finance/constants";

// The adjustment to post: actual − computed. 0 means nothing is posted.
export function reconcileDifference(computedMinor: number, actualMinor: number): number {
  const difference = actualMinor - computedMinor;
  if (!Number.isSafeInteger(difference)) {
    throw new RangeError(`Reconcile difference is not a safe integer: ${actualMinor} − ${computedMinor}`);
  }
  return difference;
}

// An adjustment must fit the same ₹1 crore cap as every amount.
export function isPostableDifference(difference: number): boolean {
  return Math.abs(difference) <= FINANCE_LIMITS.maxAmountMinor;
}
