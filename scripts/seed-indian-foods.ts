// Syncs the Indian foods dataset (≈5,000 Indian and other foods) from Hugging
// Face into the GLOBAL food catalog, so every user can search and log them.
//
//   npm run db:seed:indian-foods              report only, writes nothing
//   npm run db:seed:indian-foods -- --apply   write what the report lists
//
// Options:
//   --apply   write to the database
//   --local   read data/health/indian_foods.json instead of the API
//
// What it writes:
//   - foods that aren't in the catalog yet;
//   - the PREFERRED_ROWS in lib/health/food-sync.ts, where the dataset has two
//     rows with one name and the catalog got the less accurate one;
//   - sugar, vitamins and minerals from foods.sample.csv for foods that have no
//     data for them. The dataset only has calories, protein, carbs, fat and
//     sometimes fiber.
// Every other food that is already there is compared, reported and skipped.
// Safe to re-run: a second run finds nothing to write.
//
// Requires the schema first (migration 0009):  npm run db:health
// Dataset: https://huggingface.co/datasets/thebarbellcrew/indian-food-nutrition-5k (MIT)
import "./use-admin-db";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

import { and, eq, isNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { foodItems, type FoodItem } from "@/lib/db/schema";
import { parseFoodImport } from "@/lib/health/food-import";
import { importFoodRows } from "@/lib/health/food-import-service";
import { dropReplacedRows, foodKey, missingNutrientFill, planFoodSync, type FoodMatch } from "@/lib/health/food-sync";
import { providedNutrientKeys, type NutrientKey, type Nutrients } from "@/lib/health/nutrients";

const API =
  "https://datasets-server.huggingface.co/rows?dataset=thebarbellcrew%2Findian-food-nutrition-5k&config=default&split=train";
const PAGE_SIZE = 100; // The API's maximum.
const PARALLEL_REQUESTS = 4;
const MAX_ATTEMPTS = 6;
const SOURCE = "Indian foods dataset";
const MAX_LISTED = 20;

// tsx runs these scripts as CommonJS (no "type": "module"), so __dirname
// rather than import.meta.url.
const DATA_DIR = resolve(__dirname, "../data/health");

type DatasetRow = Record<string, unknown> & { id?: unknown };
type ApiPage = {
  rows: { row_idx: number; row: DatasetRow; truncated_cells: string[] }[];
  num_rows_total: number;
  partial: boolean;
};

async function fetchPage(offset: number): Promise<ApiPage> {
  for (let attempt = 1; ; attempt += 1) {
    let problem: string;
    let waitMs = 1000 * 2 ** (attempt - 1);
    try {
      const response = await fetch(`${API}&offset=${offset}&length=${PAGE_SIZE}`, { signal: AbortSignal.timeout(15_000) });
      if (response.ok) return (await response.json()) as ApiPage;
      problem = `HTTP ${response.status}`;
      // A rate limit or server error passes; any other status won't.
      if (response.status !== 429 && response.status < 500) throw new Error(`The dataset API answered ${problem}.`);
      const retryAfter = Number(response.headers.get("retry-after"));
      if (retryAfter > 0) waitMs = Math.min(retryAfter, 60) * 1000;
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("The dataset API answered")) throw error;
      problem = error instanceof Error ? error.message : String(error);
    }
    if (attempt === MAX_ATTEMPTS) {
      const hint = problem === "HTTP 429" ? " Hugging Face limits how often it can be read: wait a few minutes, or use --local." : "";
      throw new Error(`Couldn't read rows from ${offset}: ${problem}.${hint}`);
    }
    await new Promise((done) => setTimeout(done, waitMs));
  }
}

async function fetchDataset(): Promise<DatasetRow[]> {
  const first = await fetchPage(0);
  const total = first.num_rows_total;
  const pages = new Map<number, ApiPage>([[0, first]]);
  const offsets: number[] = [];
  for (let offset = PAGE_SIZE; offset < total; offset += PAGE_SIZE) offsets.push(offset);
  await Promise.all(
    Array.from({ length: PARALLEL_REQUESTS }, async () => {
      for (let offset = offsets.shift(); offset !== undefined; offset = offsets.shift()) {
        pages.set(offset, await fetchPage(offset));
      }
    }),
  );

  // Sorted by row index: where names repeat, the importer keeps the last row.
  const rows = [...pages.values()].flatMap((page) => page.rows).sort((a, b) => a.row_idx - b.row_idx);
  const ids = new Set(rows.map(({ row }) => row.id));
  if (rows.length !== total || ids.size !== total || [...pages.values()].some((page) => page.partial)) {
    throw new Error(`The API returned an incomplete dataset: ${rows.length} rows, ${ids.size} ids, ${total} expected.`);
  }
  const cut = rows.filter((row) => row.truncated_cells.length > 0).length;
  if (cut > 0) throw new Error(`The API shortened values in ${cut} rows, so they can't be trusted.`);
  return rows.map(({ row }) => row);
}

function listMatches(title: string, matches: FoodMatch[]) {
  if (matches.length === 0) return;
  console.log(`\n${title} (${matches.length}):`);
  for (const { existing, differences } of matches.slice(0, MAX_LISTED)) {
    const changes = differences.map(
      ({ field, catalog, dataset }) => `${field} ${JSON.stringify(catalog)} (dataset: ${JSON.stringify(dataset)})`,
    );
    console.log(`  ${existing.name}: ${changes.join(", ") || "same values"}`);
  }
  if (matches.length > MAX_LISTED) console.log(`  … and ${matches.length - MAX_LISTED} more`);
}

type Fill = { food: FoodItem; values: Partial<Nutrients> };

async function findFills(catalog: FoodItem[]): Promise<Fill[]> {
  const sample = parseFoodImport(await readFile(resolve(DATA_DIR, "foods.sample.csv"), "utf8"), "csv");
  const byKey = new Map(catalog.map((food) => [foodKey(food), food]));
  return sample.rows.flatMap((older) => {
    const food = byKey.get(foodKey(older));
    const values = food ? missingNutrientFill(food, older) : {};
    return food && Object.keys(values).length > 0 ? [{ food, values }] : [];
  });
}

async function applyFills(fills: Fill[]) {
  await db.transaction(async (tx) => {
    for (const { food, values } of fills) {
      const before = food.providedNutrients ?? [];
      const updated = await tx
        .update(foodItems)
        .set({ ...values, providedNutrients: providedNutrientKeys([...before, ...(Object.keys(values) as NutrientKey[])]) })
        // Only if nobody changed the row's nutrient list since it was read.
        .where(and(eq(foodItems.id, food.id), isNull(foodItems.ownerUserId), eq(foodItems.providedNutrients, before)))
        .returning({ id: foodItems.id });
      if (updated.length !== 1) throw new Error(`${food.name} changed while this ran. No nutrients were filled in; run it again.`);
    }
  });
}

async function run(argv: string[]): Promise<number> {
  const { values: options } = parseArgs({
    args: argv,
    options: { apply: { type: "boolean", default: false }, local: { type: "boolean", default: false } },
    strict: true,
  });

  console.log(options.local ? "Reading data/health/indian_foods.json…" : "Fetching the dataset from Hugging Face…");
  const [dataset, catalog] = await Promise.all([
    options.local
      ? readFile(resolve(DATA_DIR, "indian_foods.json"), "utf8").then((text) => JSON.parse(text) as DatasetRow[])
      : fetchDataset(),
    db.select().from(foodItems).where(isNull(foodItems.ownerUserId)),
  ]);

  const parsed = parseFoodImport(JSON.stringify(dropReplacedRows(dataset)), "json", { defaultSource: SOURCE });
  if (parsed.errors.length > 0) {
    console.error(`\n${parsed.errors.length} problem(s) in the dataset. Nothing was written.`);
    for (const issue of parsed.errors.slice(0, MAX_LISTED)) console.error(`  row ${issue.row}: ${issue.message}`);
    return 1;
  }

  const plan = planFoodSync(parsed.rows, catalog);
  const fills = await findFills(catalog);
  const fillCount = fills.reduce((sum, { values }) => sum + Object.keys(values).length, 0);

  console.log();
  console.table({
    "Rows in the dataset": dataset.length,
    "Skipped: name repeats in the dataset": dataset.length - parsed.rows.length,
    "Skipped: already there, same values": plan.same.length,
    "Skipped: already there, other values": plan.different.length,
    "Skipped: edited in the app": plan.edited.length,
    "To add": plan.added.length,
    "To switch to the more accurate row": plan.switched.length,
    "Foods with missing nutrients to fill": fills.length,
    "Nutrient values to fill": fillCount,
  });
  listMatches("Already there with other values, not changed", plan.different);
  listMatches("Edited in the app, not changed", plan.edited);
  listMatches("To switch to the more accurate row", plan.switched);
  if (plan.added.length > 0) {
    const names = plan.added.slice(0, MAX_LISTED).map((row) => row.name);
    console.log(`\nTo add (${plan.added.length}): ${names.join(", ")}${plan.added.length > MAX_LISTED ? ", …" : ""}`);
  }
  if (fills.length > 0) {
    console.log(`\nMissing nutrients to fill (${fills.length} foods):`);
    for (const { food, values } of fills) {
      console.log(`  ${food.name}: ${Object.entries(values).map(([key, value]) => `${key} ${value}`).join(", ")}`);
    }
  }

  const writes = [...plan.added, ...plan.switched.map(({ row }) => row)];
  if (writes.length === 0 && fills.length === 0) {
    console.log("\nThe catalog is up to date. Nothing to write.");
    return 0;
  }
  if (!options.apply) {
    console.log("\nReport only: nothing was written. Run it with --apply to write these changes.");
    return 0;
  }

  if (writes.length > 0) {
    const report = await importFoodRows(
      {
        rows: writes,
        errors: [],
        // Every row that isn't written counts as skipped in the audit row.
        summary: { ...parsed.summary, totalRows: dataset.length, duplicateRows: dataset.length - writes.length },
      },
      { userId: null, scope: { kind: "global" }, fileName: "indian-food-nutrition-5k.json", format: "json" },
    );
    if (report.failure) {
      console.error(`\nImport failed and was rolled back: ${report.failure}`);
      return 1;
    }
    console.log(`\nAdded ${report.insertedRows}, switched ${report.updatedRows} (batch ${report.batchId}).`);
  }
  if (fills.length > 0) {
    await applyFills(fills);
    console.log(`Filled ${fillCount} nutrient values in ${fills.length} foods.`);
  }
  return 0;
}

run(process.argv.slice(2))
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(error instanceof Error ? `Error: ${error.message}` : error);
    process.exit(1);
  });
