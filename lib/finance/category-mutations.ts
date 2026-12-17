// Category write path (spec 11 FT-SET-03 / FT-SET-04). Like mutations.ts, every
// *Core takes the user id from its caller and scopes every statement to it;
// failures are FinanceValidationErrors.

import { and, asc, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import {
  financeBudgets,
  financeCategories,
  financeCategoryMappings,
  financeRecurringRules,
  financeTransactions,
} from "@/lib/db/finance-schema";
import { planBudgetMerge, splitChildren, type BudgetMergePlan } from "@/lib/finance/category-merge";
import { assertCategoryDepth, assertMergeCompatible } from "@/lib/finance/rules";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { addUsage, EMPTY_USAGE, getCategoryUsage, type CategoryUsage } from "@/lib/finance/category-queries";
import type { CategoryKind } from "@/lib/finance/constants";
import { FinanceValidationError, financeFieldError } from "@/lib/finance/errors";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { lockUserLedger } from "@/lib/finance/mutations";
import type {
  CategoryValues,
  InlineCategoryValues,
  MergeCategoriesValues,
  UpdateCategoryValues,
} from "@/lib/finance/schemas";
import { normalizeFinanceName } from "@/lib/finance/text";
import { userCipher } from "@/lib/security/cipher";

export const CATEGORY_GONE = "That category no longer exists.";

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string; cause?: { code?: string } } | null) ?? null;
  return code?.code === "23505" || code?.cause?.code === "23505";
}

function duplicateNameError(name: string): FinanceValidationError {
  return financeFieldError("conflict", "name", `You already have a category named ${name} here.`);
}

export type OwnCategory = {
  id: string;
  kind: CategoryKind;
  parentId: string | null;
  name: string;
  archivedAt: Date | null;
};

export async function loadOwnCategory(executor: LedgerExecutor, userId: string, id: string): Promise<OwnCategory> {
  const [row] = await executor
    .select({
      id: financeCategories.id,
      kind: financeCategories.kind,
      parentId: financeCategories.parentId,
      name: financeCategories.name,
      archivedAt: financeCategories.archivedAt,
    })
    .from(financeCategories)
    .where(and(eq(financeCategories.id, id), eq(financeCategories.userId, userId)));
  if (!row) throw new FinanceValidationError("not_found", CATEGORY_GONE);
  return { ...row, kind: row.kind as CategoryKind };
}

// Names are unique among siblings (same kind and parent), ignoring case and
// emoji. `exceptId` is the category being edited.
async function findSibling(
  executor: LedgerExecutor,
  userId: string,
  kind: CategoryKind,
  parentId: string | null,
  name: string,
  exceptId?: string,
) {
  const rows = await executor
    .select({ id: financeCategories.id, name: financeCategories.name, archivedAt: financeCategories.archivedAt })
    .from(financeCategories)
    .where(
      and(
        eq(financeCategories.userId, userId),
        eq(financeCategories.kind, kind),
        sql`coalesce(${financeCategories.parentId}, '') = ${parentId ?? ""}`,
        eq(financeCategories.nameNormalized, normalizeFinanceName(name)),
      ),
    );
  return rows.find((row) => row.id !== exceptId) ?? null;
}

// The parent a new subcategory goes under: the user's own top-level category
// of the same kind. Two levels only, so a subcategory can't be a parent.
async function resolveParent(
  executor: LedgerExecutor,
  userId: string,
  kind: CategoryKind,
  parentId: string | null,
): Promise<OwnCategory | null> {
  if (parentId === null) return null;
  const parent = await loadOwnCategory(executor, userId, parentId);
  assertCategoryDepth(parent, kind);
  return parent;
}

async function insertCategory(
  tx: LedgerExecutor,
  userId: string,
  values: { kind: CategoryKind; parentId: string | null; name: string; icon: string | null; color: string | null },
): Promise<{ id: string }> {
  const [{ next }] = await tx
    .select({ next: sql<number>`coalesce(max(${financeCategories.sortOrder}), -1) + 1` })
    .from(financeCategories)
    .where(
      and(
        eq(financeCategories.userId, userId),
        eq(financeCategories.kind, values.kind),
        sql`coalesce(${financeCategories.parentId}, '') = ${values.parentId ?? ""}`,
      ),
    );
  const [created] = await tx
    .insert(financeCategories)
    .values({
      userId,
      kind: values.kind,
      parentId: values.parentId,
      name: values.name,
      nameNormalized: normalizeFinanceName(values.name),
      icon: values.icon,
      color: values.color,
      sortOrder: Number(next),
    })
    .returning({ id: financeCategories.id });
  return created;
}

// Creates a category or subcategory at the end of its siblings.
export async function createCategoryCore(userId: string, values: CategoryValues): Promise<{ id: string }> {
  try {
    return await db.transaction(async (tx) => {
      await lockUserLedger(tx, userId);
      await resolveParent(tx, userId, values.kind, values.parentId);
      if (await findSibling(tx, userId, values.kind, values.parentId, values.name)) throw duplicateNameError(values.name);
      return insertCategory(tx, userId, values);
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError(values.name);
    throw error;
  }
}

// What the add dialog's "+ New category" chip uses: a name only. A sibling
// that already has the name is returned instead of an error, so typing an
// existing name just selects it; an archived one is refused with a hint.
export async function createCategoryInlineCore(userId: string, values: InlineCategoryValues): Promise<{ id: string }> {
  try {
    return await db.transaction(async (tx) => {
      await lockUserLedger(tx, userId);
      await resolveParent(tx, userId, values.kind, values.parentId);
      const existing = await findSibling(tx, userId, values.kind, values.parentId, values.name);
      if (existing) {
        if (existing.archivedAt) {
          throw financeFieldError("archived", "name", `${existing.name} is archived. Restore it in Settings → Categories.`);
        }
        return { id: existing.id };
      }
      return insertCategory(tx, userId, { ...values, icon: null, color: null });
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError(values.name);
    throw error;
  }
}

// Renames a category and changes its emoji and colour. Kind and parent never
// change here, and history keeps pointing at the same id.
export async function updateCategoryCore(userId: string, values: UpdateCategoryValues): Promise<{ id: string }> {
  try {
    return await db.transaction(async (tx) => {
      await lockUserLedger(tx, userId);
      const category = await loadOwnCategory(tx, userId, values.id);
      if (await findSibling(tx, userId, category.kind, category.parentId, values.name, values.id)) {
        throw duplicateNameError(values.name);
      }
      await tx
        .update(financeCategories)
        .set({
          name: values.name,
          nameNormalized: normalizeFinanceName(values.name),
          icon: values.icon,
          color: values.color,
        })
        .where(and(eq(financeCategories.id, values.id), eq(financeCategories.userId, userId)));
      return { id: values.id };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateNameError(values.name);
    throw error;
  }
}

function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

// "12 transactions, 2 budgets and 1 recurring item", or "" when nothing uses it.
export function describeUsage(usage: CategoryUsage): string {
  const parts = [
    usage.transactions > 0 ? plural(usage.transactions, "transaction") : "",
    usage.budgets > 0 ? plural(usage.budgets, "budget") : "",
    usage.rules > 0 ? plural(usage.rules, "recurring item") : "",
    usage.mappings > 0 ? plural(usage.mappings, "saved import mapping") : "",
  ].filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

// What refers to a category and its subcategories together.
export async function getCategoryReferences(
  executor: LedgerExecutor,
  userId: string,
  category: { id: string },
): Promise<CategoryUsage> {
  const children = await executor
    .select({ id: financeCategories.id })
    .from(financeCategories)
    .where(and(eq(financeCategories.userId, userId), eq(financeCategories.parentId, category.id)));
  const ids = [category.id, ...children.map((child) => child.id)];
  const usage = await getCategoryUsage(executor, userId, ids, "0001-01-01");
  // A transaction names its category and its subcategory, so the parent's
  // count already includes the children's; only their rules and mappings add.
  const own = usage.get(category.id) ?? { ...EMPTY_USAGE };
  return ids.slice(1).reduce((total, id) => {
    const child = usage.get(id) ?? { ...EMPTY_USAGE };
    return addUsage(total, { ...child, transactions: 0 });
  }, own);
}

// Deletes a category (and its subcategories) that nothing refers to. One that
// is used is refused with the counts, and the message says what to do instead.
export async function deleteCategoryCore(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const category = await loadOwnCategory(tx, userId, id);
    const references = await getCategoryReferences(tx, userId, category);
    const used = describeUsage(references);
    if (used) {
      throw new FinanceValidationError(
        "in_use",
        `${category.name} is used by ${used}. Merge it into another category, or archive it to hide it from pickers.`,
      );
    }
    await tx.delete(financeCategories).where(and(eq(financeCategories.id, id), eq(financeCategories.userId, userId)));
  });
}

// ---------------------------------------------------------------------------
// Reorder and archive (spec 11 FT-SET-04)
// ---------------------------------------------------------------------------

// Saves a drag-and-drop order: the listed categories take positions 0…n-1.
// They must be siblings (same kind and same parent), so one drag never moves a
// category between lists.
export async function reorderCategoriesCore(userId: string, orderedIds: readonly string[]): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const rows = await tx
      .select({ id: financeCategories.id, kind: financeCategories.kind, parentId: financeCategories.parentId })
      .from(financeCategories)
      .where(and(eq(financeCategories.userId, userId), inArray(financeCategories.id, [...orderedIds])));
    if (rows.length !== orderedIds.length) throw new FinanceValidationError("not_found", CATEGORY_GONE);
    const [first] = rows;
    if (rows.some((row) => row.kind !== first.kind || row.parentId !== first.parentId)) {
      throw new FinanceValidationError("invalid", "Categories can only be reordered within their own list.");
    }
    for (const [index, id] of orderedIds.entries()) {
      await tx
        .update(financeCategories)
        .set({ sortOrder: index })
        .where(and(eq(financeCategories.id, id), eq(financeCategories.userId, userId)));
    }
  });
}

// Hides a category from pickers. It stays in history, reports and filters, and
// keeps its budget. Archiving a category also archives its subcategories, which
// can't be reached without it.
export async function archiveCategoryCore(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const category = await loadOwnCategory(tx, userId, id);
    if (category.archivedAt) return;
    const now = new Date();
    await tx
      .update(financeCategories)
      .set({ archivedAt: now })
      .where(
        and(
          eq(financeCategories.userId, userId),
          sql`(${financeCategories.id} = ${id} or ${financeCategories.parentId} = ${id}) and ${financeCategories.archivedAt} is null`,
        ),
      );
  });
}

// Brings a category back. A subcategory needs its category restored first.
export async function unarchiveCategoryCore(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const category = await loadOwnCategory(tx, userId, id);
    if (category.parentId) {
      const parent = await loadOwnCategory(tx, userId, category.parentId);
      if (parent.archivedAt) {
        throw new FinanceValidationError("invalid", `Restore ${parent.name} first. ${category.name} belongs to it.`);
      }
    }
    await tx
      .update(financeCategories)
      .set({ archivedAt: null })
      .where(
        and(
          eq(financeCategories.userId, userId),
          sql`${financeCategories.id} = ${id} or ${financeCategories.parentId} = ${id}`,
        ),
      );
  });
}

// ---------------------------------------------------------------------------
// Merge (spec 11 FT-SET-04)
// ---------------------------------------------------------------------------

export type MergePreview = {
  fromName: string;
  intoName: string;
  // A subcategory merged into a category loses its subcategory on each row.
  fromIsSub: boolean;
  transactions: number;
  recurringRules: number;
  mappings: number;
  // A's budgets that move under B, and how many exist on both sides (summed).
  budgetsMoved: number;
  budgetConflicts: { month: string | null; fromMinor: number; intoMinor: number; totalMinor: number }[];
  subcategoriesMoved: number;
  subcategoriesMerged: number;
};

type MergePlan = {
  from: OwnCategory;
  into: OwnCategory;
  fromChildren: { id: string; name: string; nameNormalized: string }[];
  intoChildren: { id: string; name: string; nameNormalized: string }[];
  budgets: BudgetMergePlan;
  preview: MergePreview;
};

async function buildMergePlan(
  executor: LedgerExecutor,
  userId: string,
  fromId: string,
  intoId: string,
): Promise<MergePlan> {
  const [from, into] = [await loadOwnCategory(executor, userId, fromId), await loadOwnCategory(executor, userId, intoId)];
  assertMergeCompatible(from, into);

  const childrenOf = (parentId: string) =>
    executor
      .select({
        id: financeCategories.id,
        name: financeCategories.name,
        nameNormalized: financeCategories.nameNormalized,
      })
      .from(financeCategories)
      .where(and(eq(financeCategories.userId, userId), eq(financeCategories.parentId, parentId)))
      .orderBy(asc(financeCategories.sortOrder));
  const cipher = await userCipher(userId);
  const budgetsOf = async (categoryId: string) =>
    (
      await executor
        .select({
          month: financeBudgets.month,
          amountMinor: financeBudgets.amountMinor,
          amountMinorEnc: financeBudgets.amountMinorEnc,
        })
        .from(financeBudgets)
        .where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.categoryId, categoryId)))
    ).map(({ amountMinorEnc, ...row }) => ({
      month: row.month,
      amountMinor: Number(cipher.openNumber("FinanceBudget", "amountMinor", amountMinorEnc, row.amountMinor)),
    }));

  const isSub = from.parentId !== null;
  const [fromChildren, intoChildren, fromBudgets, intoBudgets, usage] = await Promise.all([
    isSub ? Promise.resolve([]) : childrenOf(from.id),
    isSub || into.parentId !== null ? Promise.resolve([]) : childrenOf(into.id),
    isSub ? Promise.resolve([]) : budgetsOf(from.id),
    isSub || into.parentId !== null ? Promise.resolve([]) : budgetsOf(into.id),
    getCategoryUsage(executor, userId, [from.id], "0001-01-01"),
  ]);
  const budgets = planBudgetMerge(fromBudgets, intoBudgets);
  const split = splitChildren(fromChildren, intoChildren);
  const own = usage.get(from.id) ?? { ...EMPTY_USAGE };
  return {
    from,
    into,
    fromChildren,
    intoChildren,
    budgets,
    preview: {
      fromName: from.name,
      intoName: into.name,
      fromIsSub: isSub,
      transactions: own.transactions,
      recurringRules: own.rules,
      mappings: own.mappings,
      budgetsMoved: budgets.moves.length,
      budgetConflicts: budgets.sums,
      subcategoriesMoved: split.moved.length,
      subcategoriesMerged: split.merged.length,
    },
  };
}

// What merging would do, as counts, for the confirmation step. Changes nothing.
export async function previewMergeCategoriesCore(userId: string, fromId: string, intoId: string): Promise<MergePreview> {
  return (await buildMergePlan(db, userId, fromId, intoId)).preview;
}

// Merges `from` into `into` in one DB transaction, then deletes `from`. Every
// row keeps its amount and date, so no month's income, spent or carried-forward
// total changes; only which category the rows name.
//   category → category: its transactions, rules and mappings move over, its
//     subcategories move under the target (same-named ones merge), and budgets
//     move or, when both sides have one for the month, add up (after the
//     person has confirmed that).
//   subcategory → category: the rows become plain rows of that category.
//   subcategory → subcategory: the rows take the other subcategory.
export async function mergeCategoriesCore(userId: string, values: MergeCategoriesValues): Promise<MergePreview> {
  return db.transaction(async (tx) => {
    await lockUserLedger(tx, userId);
    const plan = await buildMergePlan(tx, userId, values.fromId, values.intoId);
    const { from, into } = plan;

    if (plan.budgets.sums.length > 0 && !values.confirmBudgets) {
      throw financeFieldError(
        "invalid",
        "confirmBudgets",
        `Both have a budget for ${plan.budgets.sums.length === 1 ? "one month" : `${plan.budgets.sums.length} months`}. Confirm to add them together.`,
      );
    }
    const tooBig = plan.budgets.sums.find((entry) => entry.totalMinor > FINANCE_LIMITS.maxAmountMinor);
    if (tooBig) {
      throw financeFieldError("invalid", "confirmBudgets", "The combined budget would be above ₹1 crore.");
    }

    const t = financeTransactions;
    const rules = financeRecurringRules;
    const mappings = financeCategoryMappings;

    if (from.parentId !== null) {
      // Subcategory: rows lose it, or take the other subcategory (and its parent).
      const newCategoryId = into.parentId ?? into.id;
      const newSubcategoryId = into.parentId ? into.id : null;
      await tx
        .update(t)
        .set({ categoryId: newCategoryId, subcategoryId: newSubcategoryId })
        .where(and(eq(t.userId, userId), eq(t.subcategoryId, from.id)));
      await tx
        .update(rules)
        .set({ categoryId: newCategoryId, subcategoryId: newSubcategoryId })
        .where(and(eq(rules.userId, userId), eq(rules.subcategoryId, from.id)));
      await tx
        .update(mappings)
        .set({ categoryId: newCategoryId, subcategoryId: newSubcategoryId })
        .where(and(eq(mappings.userId, userId), eq(mappings.subcategoryId, from.id)));
    } else {
      const split = splitChildren(plan.fromChildren, plan.intoChildren);
      for (const [child, twin] of split.merged) {
        await tx.update(t).set({ subcategoryId: twin.id }).where(and(eq(t.userId, userId), eq(t.subcategoryId, child.id)));
        await tx
          .update(rules)
          .set({ subcategoryId: twin.id })
          .where(and(eq(rules.userId, userId), eq(rules.subcategoryId, child.id)));
        await tx
          .update(mappings)
          .set({ subcategoryId: twin.id })
          .where(and(eq(mappings.userId, userId), eq(mappings.subcategoryId, child.id)));
        await tx.delete(financeCategories).where(and(eq(financeCategories.id, child.id), eq(financeCategories.userId, userId)));
      }
      for (const child of split.moved) {
        await tx
          .update(financeCategories)
          .set({ parentId: into.id })
          .where(and(eq(financeCategories.id, child.id), eq(financeCategories.userId, userId)));
      }
      await tx.update(t).set({ categoryId: into.id }).where(and(eq(t.userId, userId), eq(t.categoryId, from.id)));
      await tx.update(rules).set({ categoryId: into.id }).where(and(eq(rules.userId, userId), eq(rules.categoryId, from.id)));
      await tx
        .update(mappings)
        .set({ categoryId: into.id })
        .where(and(eq(mappings.userId, userId), eq(mappings.categoryId, from.id)));

      for (const entry of plan.budgets.sums) {
        const monthMatch =
          entry.month === null ? sql`${financeBudgets.month} is null` : eq(financeBudgets.month, entry.month);
        await tx
          .update(financeBudgets)
          .set({
            amountMinor: entry.totalMinor,
            amountMinorEnc: (await userCipher(userId)).number("FinanceBudget", "amountMinor", entry.totalMinor),
          })
          .where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.categoryId, into.id), monthMatch));
        await tx
          .delete(financeBudgets)
          .where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.categoryId, from.id), monthMatch));
      }
      await tx
        .update(financeBudgets)
        .set({ categoryId: into.id })
        .where(and(eq(financeBudgets.userId, userId), eq(financeBudgets.categoryId, from.id)));
    }

    await tx.delete(financeCategories).where(and(eq(financeCategories.id, from.id), eq(financeCategories.userId, userId)));
    return plan.preview;
  });
}
