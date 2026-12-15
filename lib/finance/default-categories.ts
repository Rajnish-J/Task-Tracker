import { eq } from "drizzle-orm";

import type { db } from "@/lib/db";
import { financeCategories } from "@/lib/db/schema";

import type { CategoryKind } from "./constants";
import { normalizeFinanceName } from "./text";

// The default category set, copied into a user's own FinanceCategory rows at
// setup (spec 11) or on their first import (spec 12). Never a shared global
// table: once seeded, the rows are the user's to rename, archive or delete.
//
// ⚑ Proposed set, pending decision #93 (review the proposed category mapping).

export type DefaultCategory = {
  kind: CategoryKind;
  name: string;
  icon: string;
  subcategories: readonly string[];
};

export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  {
    kind: "expense",
    name: "Food & Dining",
    icon: "🍜",
    subcategories: ["Snacks", "Breakfast", "Lunch", "Dinner", "Eating out", "Beverages"],
  },
  {
    kind: "expense",
    name: "Groceries & Household",
    icon: "🪑",
    subcategories: ["Kitchen", "Toiletries", "Appliances", "Stationery", "Home needs"],
  },
  { kind: "expense", name: "Transport", icon: "🚖", subcategories: ["Metro", "Bus", "Train", "Taxi / Auto"] },
  { kind: "expense", name: "Fitness", icon: "🏋️", subcategories: ["Gym fee", "Diet", "Accessories"] },
  { kind: "expense", name: "Health", icon: "🧘", subcategories: ["Medicine", "Hospital", "General"] },
  {
    kind: "expense",
    name: "Bills & Subscriptions",
    icon: "🧾",
    subcategories: ["Mobile recharge", "Wi-Fi", "Electricity", "Spotify", "Hotstar", "Other bills"],
  },
  { kind: "expense", name: "Apparel", icon: "🧥", subcategories: ["Clothing", "Shoes", "Fashion", "Laundry"] },
  { kind: "expense", name: "Personal Care", icon: "💄", subcategories: ["Haircut", "Makeup", "Accessories"] },
  { kind: "expense", name: "Social Life", icon: "👬", subcategories: ["Friends", "Outings"] },
  {
    kind: "expense",
    name: "Travel",
    icon: "✈️",
    subcategories: ["Travel", "Food", "Gifts", "Accessories", "Expenses"],
  },
  { kind: "expense", name: "Electronics & Accessories", icon: "🖱️", subcategories: [] },
  { kind: "expense", name: "Office", icon: "🏢", subcategories: ["Celebrations"] },
  { kind: "expense", name: "Education", icon: "📙", subcategories: ["Academy", "Schooling"] },
  { kind: "expense", name: "Gifts", icon: "🎁", subcategories: [] },
  { kind: "expense", name: "Other", icon: "📦", subcategories: [] },
  { kind: "income", name: "Salary", icon: "💰", subcategories: [] },
  { kind: "income", name: "Bonus", icon: "🏅", subcategories: ["Variable pay", "Gift vouchers"] },
  { kind: "income", name: "Allowance & Reimbursement", icon: "🤑", subcategories: [] },
  { kind: "income", name: "Petty cash", icon: "💵", subcategories: [] },
  { kind: "income", name: "Refunds & Shares", icon: "🔁", subcategories: [] },
  { kind: "income", name: "Other income", icon: "➕", subcategories: [] },
];

// Key into the map seedDefaultCategories returns. Subcategory names repeat
// across parents ("Accessories"), so a subcategory is keyed by its parent too:
//   categoryKey("expense", "Food & Dining")           -> "expense:food & dining"
//   categoryKey("expense", "Travel", "Accessories")   -> "expense:travel › accessories"
export function categoryKey(kind: CategoryKind, category: string, subcategory?: string): string {
  const parent = `${kind}:${normalizeFinanceName(category)}`;
  return subcategory === undefined ? parent : `${parent} › ${normalizeFinanceName(subcategory)}`;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Copies DEFAULT_CATEGORIES into the user's rows. Idempotent: rows that already
// exist (same kind, parent and normalized name, archived or not) are left as
// they are, so running it twice creates no duplicates. Returns categoryKey →
// id for every category and subcategory the user now has, defaults or not.
//
// `only` limits the seed to those categories (by categoryKey of the top-level
// row; subcategories come with their parent), for the setup wizard's "drop the
// ones you don't want". Omitted = the whole set.
export async function seedDefaultCategories(
  tx: Tx,
  userId: string,
  only?: ReadonlySet<string>,
): Promise<Map<string, string>> {
  const chosen = DEFAULT_CATEGORIES.filter((category) => !only || only.has(categoryKey(category.kind, category.name)));
  if (chosen.length === 0) return loadCategoryKeys(tx, userId);

  await tx
    .insert(financeCategories)
    .values(
      chosen.map((category, index) => ({
        userId,
        kind: category.kind,
        name: category.name,
        nameNormalized: normalizeFinanceName(category.name),
        icon: category.icon,
        sortOrder: index,
      })),
    )
    .onConflictDoNothing();

  let ids = await loadCategoryKeys(tx, userId);

  const children = chosen.flatMap((category) => {
    const parentId = ids.get(categoryKey(category.kind, category.name));
    if (parentId === undefined) return [];
    return category.subcategories.map((name, index) => ({
      userId,
      kind: category.kind,
      parentId,
      name,
      nameNormalized: normalizeFinanceName(name),
      sortOrder: index,
    }));
  });

  if (children.length > 0) {
    await tx.insert(financeCategories).values(children).onConflictDoNothing();
    ids = await loadCategoryKeys(tx, userId);
  }

  return ids;
}

async function loadCategoryKeys(tx: Tx, userId: string): Promise<Map<string, string>> {
  const rows = await tx
    .select({
      id: financeCategories.id,
      kind: financeCategories.kind,
      parentId: financeCategories.parentId,
      nameNormalized: financeCategories.nameNormalized,
    })
    .from(financeCategories)
    .where(eq(financeCategories.userId, userId));

  const byId = new Map(rows.map((row) => [row.id, row]));
  const keys = new Map<string, string>();
  for (const row of rows) {
    const parent = row.parentId === null ? undefined : byId.get(row.parentId);
    const key =
      parent === undefined
        ? `${row.kind}:${row.nameNormalized}`
        : `${row.kind}:${parent.nameNormalized} › ${row.nameNormalized}`;
    keys.set(key, row.id);
  }
  return keys;
}
