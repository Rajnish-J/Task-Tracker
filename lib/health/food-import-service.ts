import { createId } from "@paralleldrive/cuid2";
import { getTableColumns, sql, type SQL } from "drizzle-orm";

import { db } from "@/lib/db";
import { foodImportBatches, foodItems, type FoodImportError, type NewFoodItem } from "@/lib/db/schema";
import type { FoodImportFormat, FoodImportStatus } from "@/lib/health/constants";
import type { FoodImportResult, NormalizedFoodRow } from "@/lib/health/food-import";
import { NUTRIENT_KEYS } from "@/lib/health/nutrients";

// Import persistence (spec 4 HT-FOOD-02). Writes parsed rows to FoodItem and
// leaves one FoodImportBatch audit row per run. No next/* imports: the CLI
// script uses this too.
//
// Rules:
//   - Dedupe on (nameNormalized, brand) within the scope: the global catalog
//     (ownerUserId NULL) or one user's custom foods. Re-importing updates
//     values in place; id, nameNormalized, brand and ownerUserId never change,
//     so FoodEntry.foodItemId references stay valid.
//   - A custom food the user created in the app (source = CUSTOM_FOOD_SOURCE)
//     is never overwritten by an import into their scope; it counts as skipped.
//     Global imports can't touch custom foods at all (different unique index).
//   - The whole import runs in one transaction, in statements of
//     CHUNK_SIZE rows. On any failure nothing is written and the batch is
//     recorded as failed.
//   - totalRows = inserted + updated + skipped + errorRows, where skipped also
//     counts earlier in-file duplicates.

// Marks foods created with the custom-food form.
export const CUSTOM_FOOD_SOURCE = "custom";

// 500 rows × 35 columns ≈ 17.5k bind parameters, well under Postgres's 65,535.
const CHUNK_SIZE = 500;
// FoodImportBatch.errors keeps the first 100 problems.
const MAX_STORED_ERRORS = 100;

export type FoodImportScope = { kind: "global" } | { kind: "owner"; ownerUserId: string };

export type FoodImportReport = {
  batchId: string;
  status: FoodImportStatus;
  totalRows: number;
  insertedRows: number;
  updatedRows: number;
  skippedRows: number;
  errorRows: number;
  // The first MAX_STORED_ERRORS row problems, as stored on the batch.
  errors: FoodImportError[];
  // Why the batch failed, when it did.
  failure: string | null;
};

// The FoodItem insert values for a normalized row.
export function toFoodItemRow(row: NormalizedFoodRow, ownerUserId: string | null): NewFoodItem & { id: string } {
  const nutrients = Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, row[key]]));
  return {
    id: createId(),
    name: row.name,
    nameNormalized: row.nameNormalized,
    brand: row.brand,
    category: row.category,
    cuisine: row.cuisine,
    baseUnit: row.baseUnit,
    servingLabel: row.servingLabel,
    servingSizeG: row.servingSizeG,
    ...nutrients,
    // An imported row must stay updatable by later imports, so it can't carry
    // the custom-form marker.
    source: row.source === CUSTOM_FOOD_SOURCE ? null : row.source,
    sourceRef: row.sourceRef,
    isVerified: row.isVerified,
    ownerUserId,
    searchText: row.searchText,
    aliases: row.aliases,
    diet: row.diet,
    // An explicit null so the upsert's column list stays the same for every row.
    servings: row.servings ?? null,
    providedNutrients: row.providedNutrients,
  };
}

type FoodItemRow = ReturnType<typeof toFoodItemRow>;
type FoodItemKey = keyof FoodItemRow;

const KEEP_ON_CONFLICT = new Set<string>(["id", "nameNormalized", "brand", "ownerUserId"]);

// A bind parameter for one cell. The statement is raw SQL, so drizzle's column
// encoders don't run: jsonb is serialized here (the driver would otherwise
// send a JS array as a Postgres array), and text[] goes in as one sql.param
// (a bare array in sql`` would expand to a "($1, $2)" list) with a cast.
function sqlValue(key: FoodItemKey, value: unknown): SQL {
  if (value === null || value === undefined) return sql`${null}`;
  if (key === "servings") return sql`${JSON.stringify(value)}::jsonb`;
  if (key === "aliases" || key === "providedNutrients") return sql`${sql.param(value)}::text[]`;
  return sql`${value}`;
}

// One multi-row upsert. drizzle's onConflictDoUpdate only targets plain
// columns, and both dedupe indexes are partial expression indexes, so the
// statement is written by hand.
function upsertStatement(rows: FoodItemRow[], scope: FoodImportScope): SQL {
  const columns = getTableColumns(foodItems);
  const keys = Object.keys(rows[0]) as FoodItemKey[];
  const ident = (key: FoodItemKey) => sql.identifier(columns[key].name);
  const updates = sql.join(
    [
      ...keys
        .filter((key) => !KEEP_ON_CONFLICT.has(key))
        .map((key) => sql`${ident(key)} = excluded.${ident(key)}`),
      sql`"updatedAt" = now()`,
    ],
    sql`, `,
  );
  // A row someone corrected in the app (editedAt set) is never overwritten.
  const conflict =
    scope.kind === "global"
      ? sql`on conflict ("nameNormalized", coalesce("brand", '')) where "ownerUserId" is null
          do update set ${updates} where "FoodItem"."editedAt" is null`
      : sql`on conflict ("ownerUserId", "nameNormalized", coalesce("brand", '')) where "ownerUserId" is not null
          do update set ${updates} where "FoodItem"."source" is distinct from ${CUSTOM_FOOD_SOURCE}
            and "FoodItem"."editedAt" is null`;

  return sql`
    insert into ${foodItems} (${sql.join(keys.map(ident), sql`, `)})
    values ${sql.join(
      rows.map((row) => sql`(${sql.join(keys.map((key) => sqlValue(key, row[key])), sql`, `)})`),
      sql`, `,
    )}
    ${conflict}
    returning (xmax = 0) as "inserted"
  `;
}

export async function importFoodRows(
  parsed: Pick<FoodImportResult, "rows" | "errors" | "summary">,
  options: { userId: string | null; scope: FoodImportScope; fileName: string; format: FoodImportFormat },
): Promise<FoodImportReport> {
  const { rows, summary } = parsed;
  const ownerUserId = options.scope.kind === "owner" ? options.scope.ownerUserId : null;
  const errors: FoodImportError[] = parsed.errors.slice(0, MAX_STORED_ERRORS);

  let insertedRows = 0;
  let updatedRows = 0;
  let writeSkipped = 0;
  let failure: string | null = null;

  if (rows.length > 0) {
    try {
      const counts = await db.transaction(async (tx) => {
        let inserted = 0;
        let written = 0;
        for (let start = 0; start < rows.length; start += CHUNK_SIZE) {
          const chunk = rows.slice(start, start + CHUNK_SIZE).map((row) => toFoodItemRow(row, ownerUserId));
          const result = await tx.execute<{ inserted: boolean }>(upsertStatement(chunk, options.scope));
          written += result.rows.length;
          inserted += result.rows.filter((row) => row.inserted).length;
        }
        return { inserted, written };
      });
      insertedRows = counts.inserted;
      updatedRows = counts.written - counts.inserted;
      writeSkipped = rows.length - counts.written;
    } catch (error) {
      failure = error instanceof Error ? error.message : String(error);
    }
  }

  const status: FoodImportStatus = failure ? "failed" : "completed";
  const report = {
    status,
    totalRows: summary.totalRows,
    // A failed transaction wrote nothing.
    insertedRows: failure ? 0 : insertedRows,
    updatedRows: failure ? 0 : updatedRows,
    skippedRows: failure ? summary.totalRows - summary.errorRows : summary.duplicateRows + writeSkipped,
    errorRows: summary.errorRows,
    errors: failure
      ? [{ row: 0, message: `Import failed and was rolled back: ${failure}` }, ...errors].slice(0, MAX_STORED_ERRORS)
      : errors,
  };

  const [batch] = await db
    .insert(foodImportBatches)
    .values({ userId: options.userId, fileName: options.fileName, format: options.format, ...report })
    .returning({ id: foodImportBatches.id });

  return { batchId: batch.id, ...report, failure };
}
