// Category write path (spec 11 FT-SET-03 / FT-SET-04). Like mutations.ts, every
// *Core takes the user id from its caller and scopes every statement to it;
// failures are FinanceValidationErrors.

import { and, eq, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { financeCategories } from "@/lib/db/finance-schema";
import { addUsage, EMPTY_USAGE, getCategoryUsage, type CategoryUsage } from "@/lib/finance/category-queries";
import type { CategoryKind } from "@/lib/finance/constants";
import { FinanceValidationError, financeFieldError } from "@/lib/finance/errors";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import { lockUserLedger } from "@/lib/finance/mutations";
import type { CategoryValues, InlineCategoryValues, UpdateCategoryValues } from "@/lib/finance/schemas";
import { normalizeFinanceName } from "@/lib/finance/text";

export const CATEGORY_GONE = "That category no longer exists.";

function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string; cause?: { code?: string } } | null) ?? null;
  return code?.code === "23505" || code?.cause?.code === "23505";
}

function duplicateNameError(name: string): FinanceValidationError {
  return financeFieldError("invalid", "name", `You already have a category named ${name} here.`);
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
  if (parent.parentId !== null) {
    throw financeFieldError("invalid", "parentId", "A subcategory can't have its own subcategories.");
  }
  if (parent.kind !== kind) {
    throw financeFieldError("invalid", "kind", "A subcategory is always the same kind as its category.");
  }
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
          throw financeFieldError("invalid", "name", `${existing.name} is archived. Restore it in Settings → Categories.`);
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
        "invalid",
        `${category.name} is used by ${used}. Merge it into another category, or archive it to hide it from pickers.`,
      );
    }
    await tx.delete(financeCategories).where(and(eq(financeCategories.id, id), eq(financeCategories.userId, userId)));
  });
}
