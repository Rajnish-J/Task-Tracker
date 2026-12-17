// Imports a downloaded food file into the catalog (spec 4 HT-FOOD-03).
//
//   npm run db:import:health-foods -- --file ./ref/indian-foods.csv [--strict]
//
// Options:
//   --file <path>          .csv or .json (required)
//   --format csv|json      defaults to the file extension
//   --user <email|id>      import as that user's custom foods; without it the
//                          rows go to the GLOBAL catalog, visible to everyone
//   --strict               any row error aborts the import: nothing is written
//                          and the process exits 1
//   --source <text>        source for rows that have none (e.g. "IFCT 2017")
//   --units k=u,...        units of micronutrient columns without a suffix,
//                          e.g. --units vitamin_a=mg,sodium=g
//
// Re-running the same file is safe: rows are matched by name + brand and
// updated in place. Every run writes a FoodImportBatch audit row.
// Don't commit third-party datasets unless their license allows it.
import "./use-admin-db";
import { readFile, stat } from "node:fs/promises";
import { basename, extname, resolve } from "node:path";
import { parseArgs } from "node:util";

import { eq, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { HEALTH_LIMITS, type FoodImportFormat } from "@/lib/health/constants";
import { parseFoodImport, parseSourceUnitHints, type ImportIssue } from "@/lib/health/food-import";
import { importFoodRows, type FoodImportScope } from "@/lib/health/food-import-service";
import { NUTRIENTS } from "@/lib/health/nutrients";

const MAX_LISTED_ISSUES = 20;

class UsageError extends Error {}

function formatIssue(issue: ImportIssue): string {
  const where = issue.row === 0 ? "file" : `row ${issue.row}`;
  return `  ${where}${issue.field ? ` [${issue.field}]` : ""}: ${issue.message}`;
}

function printIssues(label: string, issues: ImportIssue[]) {
  if (issues.length === 0) return;
  console.log(`\n${label} (${issues.length}):`);
  for (const issue of issues.slice(0, MAX_LISTED_ISSUES)) console.log(formatIssue(issue));
  if (issues.length > MAX_LISTED_ISSUES) console.log(`  … and ${issues.length - MAX_LISTED_ISSUES} more`);
}

async function resolveUser(value: string): Promise<{ id: string; email: string }> {
  const [found] = await db
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(or(eq(user.id, value), eq(user.email, value.toLowerCase())))
    .limit(1);
  if (!found) throw new UsageError(`No user with id or email "${value}".`);
  return found;
}

export async function run(argv: string[]): Promise<number> {
  const { values } = parseArgs({
    args: argv,
    options: {
      file: { type: "string" },
      format: { type: "string" },
      user: { type: "string" },
      strict: { type: "boolean", default: false },
      source: { type: "string" },
      units: { type: "string" },
    },
    strict: true,
  });

  if (!values.file) throw new UsageError("Pass --file <path to .csv or .json>.");
  const path = resolve(values.file);
  const extension = extname(path).toLowerCase();
  const format = (values.format ?? extension.slice(1)) as FoodImportFormat;
  if (format !== "csv" && format !== "json") {
    throw new UsageError(`Only .csv and .json files can be imported (got "${extension || values.format}").`);
  }

  const maxBytes = HEALTH_LIMITS.food.importMaxBytesScript;
  const { size } = await stat(path);
  if (size > maxBytes) {
    throw new UsageError(`The file is ${(size / 1024 / 1024).toFixed(1)} MB; the limit is 5 MB. Split it first.`);
  }

  const hints = parseSourceUnitHints(values.units);
  if ("error" in hints) throw new UsageError(String(hints.error));

  const owner = values.user ? await resolveUser(values.user) : null;
  const scope: FoodImportScope = owner ? { kind: "owner", ownerUserId: owner.id } : { kind: "global" };
  if (owner) {
    console.log(`Importing as custom foods for ${owner.email}.`);
  } else {
    console.log("=".repeat(64));
    console.log("  GLOBAL CATALOG IMPORT: these foods will be visible to every user.");
    console.log("  Pass --user <email> to import them as one user's custom foods.");
    console.log("=".repeat(64));
  }

  const input = await readFile(path, "utf8");
  const parsed = parseFoodImport(input, format, {
    sourceUnitHints: hints,
    defaultSource: values.source ?? null,
    maxBytes,
  });

  console.log(`\nParsed ${basename(path)}: ${parsed.summary.totalRows} rows, ${parsed.summary.validRows} valid.`);
  if (parsed.summary.unknownColumns.length > 0) {
    console.log(`Ignored columns: ${parsed.summary.unknownColumns.join(", ")}`);
  }
  if (parsed.summary.unitlessColumns.length > 0) {
    console.log(
      `Assumed units for unitless columns: ${parsed.summary.unitlessColumns
        .map((key) => `${NUTRIENTS[key].importKey}=${hints[key] ?? NUTRIENTS[key].unit}`)
        .join(", ")}`,
    );
  }
  printIssues("Errors", parsed.errors);
  printIssues("Warnings", parsed.warnings);

  if (values.strict && parsed.errors.length > 0) {
    console.error(`\n--strict: ${parsed.summary.errorRows} row(s) have errors. Nothing was imported.`);
    return 1;
  }
  if (parsed.rows.length === 0 && parsed.errors.some((issue) => issue.row === 0)) {
    console.error("\nThe file couldn't be read. Nothing was imported.");
    return 1;
  }

  const report = await importFoodRows(parsed, {
    userId: owner?.id ?? null,
    scope,
    fileName: basename(path),
    format,
  });

  console.log();
  console.table({
    total: report.totalRows,
    inserted: report.insertedRows,
    updated: report.updatedRows,
    skipped: report.skippedRows,
    errors: report.errorRows,
  });
  console.log(`Batch ${report.batchId}: ${report.status}.`);
  if (report.failure) {
    console.error(`Import failed and was rolled back: ${report.failure}`);
    return 1;
  }
  return 0;
}

// Only when run directly (the seed script imports run()).
if (process.argv[1] && /import-health-foods\.[cm]?[jt]s$/.test(process.argv[1])) {
  run(process.argv.slice(2))
    .then((code) => process.exit(code))
    .catch((error) => {
      if (error instanceof UsageError || error instanceof TypeError) console.error(`Error: ${error.message}`);
      else if ((error as NodeJS.ErrnoException)?.code === "ENOENT") console.error(`Error: file not found: ${error.path}`);
      else console.error(error);
      process.exit(1);
    });
}
