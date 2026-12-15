// Category and account mapping (spec 12 FT-IMPORT-04). Pure: the database
// side (loading the user's categories and saved mappings, saving the ones a
// commit used) is in mapping-db.ts.
//
// Every distinct (kind, source category, source subcategory) maps to one of
// the user's categories, resolved in this order:
//   1. the user's saved FinanceCategoryMapping
//   2. the default table below
//   3. an exact name match against the user's categories
//   4. unmapped: the user must pick before committing
// Keys are normalized (lowercase, emoji stripped, whitespace collapsed).

import type { CategoryKind } from "@/lib/finance/constants";
import type { SourceRow } from "@/lib/finance/import/types";
import { normalizeFinanceName } from "@/lib/finance/text";

// An income row in this category is a balance statement, not income
// (FT-IMPORT-05). It needs no category.
export const CHECKPOINT_CATEGORY = /carry ?forward/i;

export type MappingKey = {
  kind: CategoryKind;
  // Normalized source category and subcategory ("" = none).
  category: string;
  subcategory: string;
};

export const mappingKeyId = (key: MappingKey): string => `${key.kind}|${key.category}|${key.subcategory}`;

export function mappingKeyOf(row: Pick<SourceRow, "kind" | "sourceCategory" | "sourceSubcategory">): MappingKey | null {
  if (row.kind === "transfer") return null;
  return {
    kind: row.kind,
    category: normalizeFinanceName(row.sourceCategory),
    subcategory: normalizeFinanceName(row.sourceSubcategory ?? ""),
  };
}

export type MappingKeyUsage = {
  key: MappingKey;
  // The text as it appears in the file, for display.
  categoryLabel: string;
  subcategoryLabel: string | null;
  count: number;
  totalMinor: number;
};

export function collectMappingKeys(rows: readonly SourceRow[]): MappingKeyUsage[] {
  const usage = new Map<string, MappingKeyUsage>();
  for (const row of rows) {
    const key = mappingKeyOf(row);
    if (!key) continue;
    const id = mappingKeyId(key);
    const entry = usage.get(id);
    if (entry) {
      entry.count += 1;
      entry.totalMinor += row.amountMinor;
    } else {
      usage.set(id, {
        key,
        categoryLabel: row.sourceCategory.trim(),
        subcategoryLabel: row.sourceSubcategory?.trim() || null,
        count: 1,
        totalMinor: row.amountMinor,
      });
    }
  }
  return [...usage.values()].sort((a, b) => b.count - a.count || mappingKeyId(a.key).localeCompare(mappingKeyId(b.key)));
}

// ---------------------------------------------------------------------------
// The default table
// ---------------------------------------------------------------------------

// "=" as the target subcategory means "the source subcategory's own name".
const SAME = "=";
type Rule = readonly [sourceSubcategory: string, targetCategory: string, targetSubcategory: string | null];

type DefaultTarget = { category: string; subcategory: string | null };

const NONE = null;
const CHECKPOINT = "checkpoint";

// [kind, normalized source category, rules]. A blank source subcategory is "".
const DEFAULT_RULES: readonly (readonly [CategoryKind, string, readonly Rule[]])[] = [
  ["expense", "food", [
    ["", "Food & Dining", NONE],
    ...["snacks", "dinner", "lunch", "beverages", "breakfast", "eating out"].map((s): Rule => [s, "Food & Dining", SAME]),
  ]],
  ["expense", "household", [
    ...["", "kitchen", "toiletries", "appliances"].map((s): Rule => [s, "Groceries & Household", s === "" ? NONE : SAME]),
    ["chandlery", "Groceries & Household", "Home needs"],
    ["home needs money", "Groceries & Household", "Home needs"],
  ]],
  ["expense", "home", [
    ["banana", "Groceries & Household", "Kitchen"],
    ["", "Groceries & Household", "Kitchen"],
  ]],
  ["expense", "transport", [
    ["", "Transport", NONE],
    ["metro", "Transport", "Metro"],
    ["subway", "Transport", "Metro"],
    ["taxi", "Transport", "Taxi / Auto"],
    ["bus", "Transport", "Bus"],
    ["train", "Transport", "Train"],
  ]],
  ["expense", "gym", [
    ["diet", "Fitness", "Diet"],
    ["fee", "Fitness", "Gym fee"],
    ["accesories", "Fitness", "Accessories"],
    ["accessories", "Fitness", "Accessories"],
    ["", "Fitness", NONE],
  ]],
  ["expense", "health", [
    ["medicine", "Health", "Medicine"],
    ["hospital", "Health", "Hospital"],
    ["health", "Health", "General"],
    ["", "Health", NONE],
  ]],
  ["expense", "social life", [
    ["", "Social Life", NONE],
    ["friend", "Social Life", "Friends"],
    ["haircut", "Personal Care", "Haircut"],
  ]],
  ["expense", "apparel", [
    ...["shoes", "clothing", "fashion", "laundry"].map((s): Rule => [s, "Apparel", SAME]),
    ["", "Apparel", NONE],
  ]],
  ["expense", "expenditures", [
    ["mobile recharge", "Bills & Subscriptions", "Mobile recharge"],
    ["wifi", "Bills & Subscriptions", "Wi-Fi"],
    ["eb", "Bills & Subscriptions", "Electricity"],
    ["spotify", "Bills & Subscriptions", "Spotify"],
    ["hotstar", "Bills & Subscriptions", "Hotstar"],
    ["bill", "Bills & Subscriptions", "Other bills"],
    ["", "Bills & Subscriptions", NONE],
  ]],
  ["expense", "trip", [
    ["travel", "Travel", "Travel"],
    ["food", "Travel", "Food"],
    ["expenses", "Travel", "Expenses"],
    ["gift", "Travel", "Gifts"],
    ["accessories", "Travel", "Accessories"],
    ["", "Travel", NONE],
  ]],
  ["expense", "accessories", [["", "Electronics & Accessories", NONE]]],
  ["expense", "office", [
    ["friends cake cutting share", "Office", "Celebrations"],
    ["", "Office", NONE],
  ]],
  ["expense", "beauty", [
    ["haircut", "Personal Care", "Haircut"],
    ["makeup", "Personal Care", "Makeup"],
    ["accessories", "Personal Care", "Accessories"],
    ["", "Personal Care", NONE],
  ]],
  ["expense", "education", [
    ["academy", "Education", "Academy"],
    ["schooling", "Education", "Schooling"],
    ["", "Education", NONE],
  ]],
  ["expense", "gift", [["", "Gifts", NONE]]],
  ["expense", "other", [["", "Other", NONE]]],
  ["income", "salary", [["", "Salary", NONE]]],
  ["income", "bonus", [
    ["gift vouchers", "Bonus", "Gift vouchers"],
    ["variable pay", "Bonus", "Variable pay"],
    ["", "Bonus", NONE],
  ]],
  ["income", "petty cash", [["", "Petty cash", NONE]]],
  ["income", "allowance", [["", "Allowance & Reimbursement", NONE]]],
  ["income", "food", [["", "Refunds & Shares", NONE]]],
  ["income", "other", [["", "Other income", NONE]]],
  ["income", "last month salary carry forward", [["", CHECKPOINT, NONE]]],
];

const DEFAULT_TABLE: ReadonlyMap<string, DefaultTarget> = new Map(
  DEFAULT_RULES.flatMap(([kind, category, rules]) =>
    rules.map(([sub, targetCategory, targetSub]): [string, DefaultTarget] => [
      mappingKeyId({ kind, category, subcategory: sub }),
      { category: targetCategory, subcategory: targetSub === SAME ? sub : targetSub },
    ]),
  ),
);

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

export type CategoryRef = {
  id: string;
  kind: CategoryKind;
  parentId: string | null;
  name: string;
};

export type SavedMapping = {
  kind: CategoryKind;
  sourceCategoryNormalized: string;
  sourceSubcategoryNormalized: string;
  categoryId: string;
  subcategoryId: string | null;
};

export type MappingOrigin = "saved" | "default" | "name" | "checkpoint" | "unmapped";

export type ResolvedMapping = {
  key: MappingKey;
  origin: MappingOrigin;
  categoryId: string | null;
  subcategoryId: string | null;
};

export type MappingContext = {
  categories: readonly CategoryRef[];
  saved: readonly SavedMapping[];
};

type CategoryIndex = {
  byId: Map<string, CategoryRef>;
  top: (kind: CategoryKind, normalizedName: string) => CategoryRef | undefined;
  sub: (parentId: string, normalizedName: string) => CategoryRef | undefined;
};

function indexCategories(categories: readonly CategoryRef[]): CategoryIndex {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const top = new Map<string, CategoryRef>();
  const subs = new Map<string, CategoryRef>();
  for (const category of categories) {
    const name = normalizeFinanceName(category.name);
    if (category.parentId === null) top.set(`${category.kind}|${name}`, category);
    else subs.set(`${category.parentId}|${name}`, category);
  }
  return {
    byId,
    top: (kind, name) => top.get(`${kind}|${name}`),
    sub: (parentId, name) => subs.get(`${parentId}|${name}`),
  };
}

export function resolveMappings(keys: readonly MappingKey[], context: MappingContext): ResolvedMapping[] {
  const index = indexCategories(context.categories);
  const saved = new Map(
    context.saved.map((m) => [
      mappingKeyId({ kind: m.kind, category: m.sourceCategoryNormalized, subcategory: m.sourceSubcategoryNormalized }),
      m,
    ]),
  );

  return keys.map((key): ResolvedMapping => {
    const id = mappingKeyId(key);
    const unmapped: ResolvedMapping = { key, origin: "unmapped", categoryId: null, subcategoryId: null };

    // 0. A carry-forward category is a balance statement, not a category.
    if (key.kind === "income" && CHECKPOINT_CATEGORY.test(key.category)) {
      return { key, origin: "checkpoint", categoryId: null, subcategoryId: null };
    }

    // 1. Saved.
    const savedMapping = saved.get(id);
    if (savedMapping && index.byId.has(savedMapping.categoryId)) {
      return { key, origin: "saved", categoryId: savedMapping.categoryId, subcategoryId: savedMapping.subcategoryId };
    }

    // 2. Default table, when the user still has the target category.
    const target = DEFAULT_TABLE.get(id);
    if (target && target.category !== CHECKPOINT) {
      const category = index.top(key.kind, normalizeFinanceName(target.category));
      if (category) {
        const sub = target.subcategory ? index.sub(category.id, normalizeFinanceName(target.subcategory)) : undefined;
        return { key, origin: "default", categoryId: category.id, subcategoryId: sub?.id ?? null };
      }
    }

    // 3. Exact name match on the source category, then the subcategory.
    const named = key.category === "" ? undefined : index.top(key.kind, key.category);
    if (named) {
      const sub = key.subcategory === "" ? undefined : index.sub(named.id, key.subcategory);
      return { key, origin: "name", categoryId: named.id, subcategoryId: sub?.id ?? null };
    }
    return unmapped;
  });
}

export type MappingChoice = { categoryId: string; subcategoryId: string | null };

// An income source can't map to an expense category, and a subcategory must
// belong to the category chosen. Returns the problem, or null when it's fine.
export function checkMappingChoice(
  kind: CategoryKind,
  choice: MappingChoice,
  categories: readonly CategoryRef[],
): string | null {
  const index = indexCategories(categories);
  const category = index.byId.get(choice.categoryId);
  if (!category || category.parentId !== null) return "Pick one of your categories";
  if (category.kind !== kind) return `${kind === "income" ? "An income" : "An expense"} row needs ${kind} category`;
  if (choice.subcategoryId !== null) {
    const sub = index.byId.get(choice.subcategoryId);
    if (!sub || sub.parentId !== category.id) return "That subcategory isn't under the chosen category";
  }
  return null;
}

// ---------------------------------------------------------------------------
// Accounts
// ---------------------------------------------------------------------------

export type AccountRef = { id: string; name: string };

export type ResolvedAccount = {
  source: string;
  accountId: string | null;
  origin: "name" | "alias" | "unmapped";
};

// Money Manager's own bank account is called "Accounts".
const ACCOUNT_ALIASES: Readonly<Record<string, string>> = { accounts: "bank" };

export function resolveAccounts(sources: readonly string[], accounts: readonly AccountRef[]): ResolvedAccount[] {
  const byName = new Map(accounts.map((a) => [normalizeFinanceName(a.name), a.id]));
  return sources.map((source): ResolvedAccount => {
    const name = normalizeFinanceName(source);
    const exact = byName.get(name);
    if (exact) return { source, accountId: exact, origin: "name" };
    const alias = ACCOUNT_ALIASES[name] ? byName.get(ACCOUNT_ALIASES[name]) : undefined;
    if (alias) return { source, accountId: alias, origin: "alias" };
    return { source, accountId: null, origin: "unmapped" };
  });
}

// The distinct source accounts in the rows, transfers' target side included.
export function collectSourceAccounts(rows: readonly SourceRow[]): string[] {
  const seen = new Map<string, string>();
  for (const row of rows) {
    for (const name of [row.sourceAccount, row.targetAccount]) {
      if (name && !seen.has(normalizeFinanceName(name))) seen.set(normalizeFinanceName(name), name);
    }
  }
  return [...seen.values()];
}
