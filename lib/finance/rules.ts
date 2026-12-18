// The business rules that need more than one value to check (spec 13
// FT-VALID-02): ownership of the rows a write points at, kinds matching,
// archived rows, dates and category depth. Each rule is a plain function over
// rows the caller has already loaded (always with `userId` in the WHERE), so
// the mutation layer runs them inside the same DB transaction as the write and
// each one is unit tested without a database. A failure throws a
// FinanceValidationError, the same as a schema failure.

import { FINANCE_LIMITS, type CategoryKind } from "@/lib/finance/constants";
import { financeFieldError } from "@/lib/finance/errors";
import { mergeRefusal, type MergeSide } from "@/lib/finance/category-merge";
import { openingDateError } from "@/lib/finance/accounts";

export type AccountRef = { id: string; archivedAt: Date | null };
export type CategoryRef = {
  id: string;
  kind: CategoryKind;
  parentId: string | null;
  archivedAt: Date | null;
};

// "Today" in the user's timezone comes from the timezone cookie; see
// getFinanceToday in lib/finance/today.ts.

// Every named account exists and belongs to the user. `found` is what the
// user-scoped query returned. Someone else's id reads exactly like a missing
// one, so a foreign id never confirms it exists.
export function assertOwnedAccounts(
  found: readonly AccountRef[],
  wanted: ReadonlyArray<readonly [field: string, id: string | undefined]>,
): Map<string, AccountRef> {
  const byId = new Map(found.map((account) => [account.id, account]));
  for (const [field, id] of wanted) {
    if (id && !byId.has(id)) throw financeFieldError("not_found", field, "Account not found.");
  }
  return byId;
}

// Archived accounts and categories can't be picked for a new row, but an
// existing row keeps working with one it already uses (`forNew` false, or the
// id is one the row already holds).
export function assertNotArchived(
  row: { archivedAt: Date | null },
  options: { field: string; noun: "account" | "category"; forNew: boolean },
): void {
  if (row.archivedAt && options.forNew) {
    throw financeFieldError(
      "archived",
      options.field,
      `That ${options.noun} is archived. Choose another or restore it first.`,
    );
  }
}

// An income takes an income category and an expense an expense one.
export function assertCategoryMatchesKind(
  category: { kind: string },
  kind: CategoryKind,
  field = "categoryId",
): void {
  if (category.kind !== kind) {
    throw financeFieldError("invalid", field, `Choose ${kind === "income" ? "an income" : "an expense"} category.`);
  }
}

// The category field takes a top-level category; the subcategory field takes
// one of its children.
export function assertSubcategoryOf(
  sub: Pick<CategoryRef, "parentId">,
  categoryId: string | undefined,
  field = "subcategoryId",
): void {
  if (sub.parentId === null || sub.parentId !== categoryId) {
    throw financeFieldError("invalid", field, "That subcategory doesn't belong to the chosen category.");
  }
}

export function assertTopLevelCategory(category: Pick<CategoryRef, "parentId">, field = "categoryId"): void {
  if (category.parentId !== null) {
    throw financeFieldError("invalid", field, "Choose a top-level category, then its subcategory.");
  }
}

// Two levels at most: a new subcategory's parent must itself be top-level and
// of the same kind.
export function assertCategoryDepth(
  parent: { parentId: string | null; kind: string },
  kind: CategoryKind,
): void {
  if (parent.parentId !== null) {
    throw financeFieldError("invalid", "parentId", "A subcategory can't have its own subcategories.");
  }
  if (parent.kind !== kind) {
    throw financeFieldError("invalid", "kind", "A subcategory is always the same kind as its category.");
  }
}

// A date can't be after the user's today. `field` names the form field.
export function assertNotFutureDate(date: string, today: string, field = "occurredOn"): void {
  if (date > today) throw financeFieldError("invalid", field, "The date can't be in the future.");
}

// An account's opening date can't fall after its first transaction, or the
// opening balance would appear after money had already moved. A new account
// has no first transaction (null) and always passes.
export function assertOpeningDateBeforeFirstTxn(
  openingDate: string | null,
  firstTransactionOn: string | null,
): void {
  const message = openingDateError(openingDate, firstTransactionOn);
  if (message) throw financeFieldError("invalid", "openingDate", message);
}

// Same kind, never into itself or its own subcategory, and a category only into
// a category. Wraps the pure rule in category-merge.ts.
export function assertMergeCompatible(from: MergeSide, into: MergeSide): void {
  const refusal = mergeRefusal(from, into);
  if (refusal) throw financeFieldError("invalid", "intoId", refusal);
}

// The amount checks the database used to make (AND-SEC-03). Amounts are stored
// encrypted, so the CHECK constraints can't see them: the cores run these
// before every write. Amounts are integer paise.
export type AmountSubject = "transaction" | "adjustment" | "recurring" | "budget" | "opening";

export function assertAmountInRange(subject: AmountSubject, amountMinor: number, field = "amountMinor"): void {
  const max = FINANCE_LIMITS.maxAmountMinor;
  if (!Number.isSafeInteger(amountMinor)) {
    throw financeFieldError("invalid", field, "Enter a whole number of paise.");
  }
  if (subject === "adjustment") {
    if (amountMinor === 0) throw financeFieldError("invalid", field, "An adjustment can't be zero.");
  } else if (subject === "opening") {
    // May be negative (an overdrawn card) or zero.
  } else if (amountMinor <= 0) {
    throw financeFieldError("invalid", field, "The amount must be more than zero.");
  }
  if (Math.abs(amountMinor) > max) {
    throw financeFieldError("limit", field, "The amount is above ₹1 crore.");
  }
}
