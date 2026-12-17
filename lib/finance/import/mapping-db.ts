// The database side of the importer's mapping (spec 12 FT-IMPORT-04): what the
// user already has, the default seed on a first import, and saving the
// mappings a commit used. Server only.

import { and, eq, isNull, sql } from "drizzle-orm";

import { userCipher } from "@/lib/security/cipher";
import { financeAccounts, financeCategories, financeCategoryMappings } from "@/lib/db/finance-schema";
import type { CategoryKind } from "@/lib/finance/constants";
import { seedDefaultCategories } from "@/lib/finance/default-categories";
import type { LedgerExecutor } from "@/lib/finance/ledger-queries";
import {
  mappingKeyId,
  type AccountRef,
  type CategoryRef,
  type MappingChoice,
  type MappingContext,
  type MappingKey,
  type SavedMapping,
} from "@/lib/finance/import/mapping";

type Tx = Parameters<Parameters<typeof import("@/lib/db").db.transaction>[0]>[0];

export async function loadCategoryRefs(executor: LedgerExecutor, userId: string): Promise<CategoryRef[]> {
  const rows = await executor
    .select({
      id: financeCategories.id,
      kind: financeCategories.kind,
      parentId: financeCategories.parentId,
      name: financeCategories.name,
    })
    .from(financeCategories)
    .where(and(eq(financeCategories.userId, userId), isNull(financeCategories.archivedAt)));
  return rows.map((row) => ({ ...row, kind: row.kind as CategoryKind }));
}

export async function loadAccountRefs(executor: LedgerExecutor, userId: string): Promise<AccountRef[]> {
  const rows = await executor
    .select({ id: financeAccounts.id, name: financeAccounts.name, nameEnc: financeAccounts.nameEnc })
    .from(financeAccounts)
    .where(and(eq(financeAccounts.userId, userId), isNull(financeAccounts.archivedAt)));
  const cipher = await userCipher(userId);
  return rows.map((row) => ({ id: row.id, name: cipher.openText("FinanceAccount", "name", row.nameEnc, row.name) ?? row.name }));
}

export async function loadMappingContext(executor: LedgerExecutor, userId: string): Promise<MappingContext> {
  const [categories, saved] = await Promise.all([
    loadCategoryRefs(executor, userId),
    executor
      .select({
        kind: financeCategoryMappings.kind,
        sourceCategoryNormalized: financeCategoryMappings.sourceCategoryNormalized,
        sourceSubcategoryNormalized: financeCategoryMappings.sourceSubcategoryNormalized,
        categoryId: financeCategoryMappings.categoryId,
        subcategoryId: financeCategoryMappings.subcategoryId,
      })
      .from(financeCategoryMappings)
      .where(eq(financeCategoryMappings.userId, userId)),
  ]);
  return { categories, saved: saved.map((row): SavedMapping => ({ ...row, kind: row.kind as CategoryKind })) };
}

// Seeds the default categories when the user has none (a first import without
// the setup wizard). Returns whether it seeded.
export async function seedCategoriesIfEmpty(tx: Tx, userId: string): Promise<boolean> {
  const [existing] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(financeCategories)
    .where(eq(financeCategories.userId, userId));
  if ((existing?.n ?? 0) > 0) return false;
  await seedDefaultCategories(tx, userId);
  return true;
}

// Saves the mappings a commit used, so the next export needs no mapping work.
// An existing mapping for the same source is replaced.
export async function saveMappings(
  tx: Tx,
  userId: string,
  entries: readonly { key: MappingKey; choice: MappingChoice }[],
): Promise<void> {
  const unique = new Map(entries.map((entry) => [mappingKeyId(entry.key), entry]));
  if (unique.size === 0) return;
  await tx
    .insert(financeCategoryMappings)
    .values(
      [...unique.values()].map(({ key, choice }) => ({
        userId,
        kind: key.kind,
        sourceCategoryNormalized: key.category,
        sourceSubcategoryNormalized: key.subcategory,
        categoryId: choice.categoryId,
        subcategoryId: choice.subcategoryId,
      })),
    )
    .onConflictDoUpdate({
      target: [
        financeCategoryMappings.userId,
        financeCategoryMappings.kind,
        financeCategoryMappings.sourceCategoryNormalized,
        financeCategoryMappings.sourceSubcategoryNormalized,
      ],
      set: {
        categoryId: sql`excluded."categoryId"`,
        subcategoryId: sql`excluded."subcategoryId"`,
        updatedAt: new Date(),
      },
    });
}
