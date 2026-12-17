// Data-preserving apply of the health module schema (specs 1, 3, 4 and 7).
// Runs every statement of each health migration individually, in order, so the
// generated migrations stay the single source of truth:
//   0005_health_module.sql        new tables, indexes, the pg_trgm extension
//   0006_health_targets_basis.sql HealthProfile.targetsWeightKg/targetsCalculatedAt
//   0007_health_food_import.sql   FoodImportBatch.userId nullable + per-owner
//                                 custom-food unique index
//   0008_health_activity.sql      ActivityLog.caloriesBurnedManual + bounded
//                                 range and steps-or-duration CHECKs
//   0009_health_food_details.sql  FoodItem aliases, diet, servings,
//                                 providedNutrients, editedAt/editedByUserId
//   0011_health_meal_logged_at.sql MealLog.loggedAt (nullable; spec 11)
//   0013_health_activity_weight_logged_at.sql
//                                 ActivityLog.loggedAt, BodyMetric.loggedAt
// 0005–0007, 0009, 0011 and 0013 are additive (0007 only relaxes a NOT NULL). 0008 tightens
// ActivityLog's CHECKs: it fails, changing nothing, if an existing row breaks
// them (durationMin 0, or neither steps nor duration); fix those rows first.
// No task-tracker table is altered, so existing users/projects/tasks are untouched.
// Idempotent: "already exists" on a re-run is logged as SKIP, not a failure.
// `npm run db:push` reaches the same tables on a fresh database (but needs the
// pg_trgm extension to exist first); this script is the data-preserving path.
// Run with:  npm run db:health   (node --env-file=.env scripts/apply-health-schema.mjs)
//
// Rollback 0006 only:
//   ALTER TABLE "HealthProfile" DROP COLUMN IF EXISTS "targetsWeightKg",
//     DROP COLUMN IF EXISTS "targetsCalculatedAt";
// Rollback 0007 only (fails if a batch row has a null userId; delete those first):
//   DROP INDEX IF EXISTS "FoodItem_owner_nameNormalized_brand_key";
//   ALTER TABLE "FoodImportBatch" ALTER COLUMN "userId" SET NOT NULL;
// Rollback 0008 only:
//   ALTER TABLE "ActivityLog" DROP CONSTRAINT IF EXISTS "ActivityLog_steps_or_duration_check",
//     DROP CONSTRAINT IF EXISTS "ActivityLog_values_range_check",
//     DROP COLUMN IF EXISTS "caloriesBurnedManual";
//   ALTER TABLE "ActivityLog" ADD CONSTRAINT "ActivityLog_values_nonnegative_check" CHECK (
//     ("steps" is null or "steps" >= 0) and ("durationMin" is null or "durationMin" >= 0)
//     and ("distanceKm" is null or "distanceKm" >= 0) and ("caloriesBurned" is null or "caloriesBurned" >= 0));
// Rollback 0009 only:
//   ALTER TABLE "FoodItem" DROP COLUMN IF EXISTS "aliases", DROP COLUMN IF EXISTS "diet",
//     DROP COLUMN IF EXISTS "servings", DROP COLUMN IF EXISTS "providedNutrients",
//     DROP COLUMN IF EXISTS "editedAt", DROP COLUMN IF EXISTS "editedByUserId";
// Rollback 0011 only:
//   ALTER TABLE "MealLog" DROP COLUMN IF EXISTS "loggedAt";
// Rollback 0013 only:
//   ALTER TABLE "ActivityLog" DROP COLUMN IF EXISTS "loggedAt";
//   ALTER TABLE "BodyMetric" DROP COLUMN IF EXISTS "loggedAt";
// Rollback everything (drop in dependency order; keep pg_trgm if anything else uses it):
//   DROP TABLE IF EXISTS "FoodEntry", "MealLog", "FoodImportBatch", "FoodItem",
//     "WaterLog", "ActivityLog", "BodyMetric", "HealthProfile";
//   DROP EXTENSION IF EXISTS pg_trgm;
import { readFile } from "node:fs/promises";

import { neonConfig, Pool } from "@neondatabase/serverless";
import ws from "ws";

neonConfig.webSocketConstructor = ws;
neonConfig.poolQueryViaFetch = true;

const MIGRATIONS = [
  new URL("../drizzle/0005_health_module.sql", import.meta.url),
  new URL("../drizzle/0006_health_targets_basis.sql", import.meta.url),
  new URL("../drizzle/0007_health_food_import.sql", import.meta.url),
  new URL("../drizzle/0008_health_activity.sql", import.meta.url),
  new URL("../drizzle/0009_health_food_details.sql", import.meta.url),
  new URL("../drizzle/0011_health_meal_logged_at.sql", import.meta.url),
  new URL("../drizzle/0013_health_activity_weight_logged_at.sql", import.meta.url),
];

// Postgres SQLSTATEs meaning "this object is already there".
// 42701 = duplicate_column, for 0006's ADD COLUMNs on a re-run.
const ALREADY_EXISTS = new Set(["42P07", "42710", "42P06", "42723", "42701"]);
// Raised when the role may not create the extension.
const NO_PRIVILEGE = new Set(["42501"]);

const TRGM_INDEX = "FoodItem_searchText_trgm_idx";
const TRGM_FALLBACK = `CREATE INDEX IF NOT EXISTS "FoodItem_searchText_idx" ON "FoodItem" USING btree ("searchText");`;

function label(statement) {
  const firstLine = statement.split("\n")[0];
  return firstLine.length > 100 ? `${firstLine.slice(0, 97)}...` : firstLine;
}

const statements = [];
for (const migration of MIGRATIONS) {
  const raw = await readFile(migration, "utf8");
  statements.push(
    ...raw
      .split("--> statement-breakpoint")
      .map((chunk) =>
        chunk
          .split("\n")
          .filter((line) => !line.trimStart().startsWith("--"))
          .join("\n")
          .trim(),
      )
      .filter(Boolean),
  );
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL_ADMIN ?? process.env.DATABASE_URL });
let trgmAvailable = true;

try {
  for (let statement of statements) {
    if (!trgmAvailable && statement.includes(`"${TRGM_INDEX}"`)) {
      console.log(`WARN pg_trgm unavailable; using a plain B-tree index on searchText (degraded search).`);
      statement = TRGM_FALLBACK;
    }
    try {
      await pool.query(statement);
      console.log(`OK   ${label(statement)}`);
    } catch (err) {
      const code = err?.code;
      const msg = String(err?.message ?? err);
      if (ALREADY_EXISTS.has(code) || /already exists/i.test(msg)) {
        console.log(`SKIP ${label(statement)} (already applied)`);
      } else if (/CREATE EXTENSION/i.test(statement) && (NO_PRIVILEGE.has(code) || /permission denied/i.test(msg))) {
        trgmAvailable = false;
        console.log(`WARN ${label(statement)}: ${msg}`);
      } else {
        console.error(`FAIL ${label(statement)}: ${msg}`);
        throw err;
      }
    }
  }
} finally {
  await pool.end();
}

console.log("Done.");
