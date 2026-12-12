---
spec: "Health Database & Data Model"
slug: health-database-and-data-model
module: health
status: draft
branch: feat/health-tracker
order: 1
depends_on: []
---

# Spec: Health Database & Data Model

> **Why this spec comes first:** every screen and server action in the health module reads or writes these tables. The schema, constraints, and migration must land before navigation, dashboard, logging, or import work starts.

## 1. Context & goals

The health tracker is a **personal-only** module. Unlike projects/sections, health rows are never team-owned. Every row is owned by exactly one `user.id` and is removed with that account (`ON DELETE CASCADE`).

Goals:

- One health profile per signed-in account.
- A reusable food catalog (Indian foods plus occasional/global foods) that can be imported from CSV/JSON.
- Immutable nutrient snapshots on food entries so editing or deleting a catalog item never rewrites a user's history.
- Fast reads for dashboard ranges of 1, 3, 5, 7, 14, and 30 days.
- Explicit database-level guardrails in addition to Zod validation.

## 2. Architecture placement

```
lib/health/constants.ts        enum value arrays, labels, range options
lib/db/health-schema.ts        Drizzle tables, enums, relations, indexes
lib/db/schema.ts               re-export health schema so lib/db/index.ts loads it
drizzle/0005_health_module.sql generated migration
scripts/apply-health-schema.mjs optional data-preserving apply script
scripts/seed-health-foods.ts    dev seed + bulk import entry point
```

`lib/db/index.ts` does `import * as schema from "@/lib/db/schema"`, so `lib/db/schema.ts` must `export * from "@/lib/db/health-schema"` for `db.query.healthProfiles` etc. to resolve.

## 3. Schema at a glance

| Table | Purpose | Ownership |
|---|---|---|
| `HealthProfile` | Body stats, goal, calorie/macro/water/step targets | 1 per user, unique |
| `FoodItem` | Nutrition catalog, per 100 g or 100 ml | global + user custom |
| `FoodImportBatch` | In-app import history and row counts | per user |
| `MealLog` | A meal on a date (breakfast/lunch/dinner/snack) | per user |
| `FoodEntry` | A food + quantity inside a meal, with nutrient snapshot | per user |
| `WaterLog` | One hydration event | per user |
| `ActivityLog` | Steps / walking / jogging / gym / etc. | per user |
| `BodyMetric` | Weight and optional measurements, one row per day | per user |

All ids use `createId()` from `@paralleldrive/cuid2`, matching the existing schema.

## 4. Sub-issues

### HT-DB-01 · Health enums and shared constants

- **Spec:** Health Database & Data Model
- **Sub-issue:** Health enums and shared constants
- **Type:** Backend
- **Priority:** P0
- **Depends on:** none

**Description**

Create the value sets used by both the Postgres enums and the UI so labels and values never drift.

**Tasks**

- [x] Create `lib/health/constants.ts` with:
  - `SEX_VALUES = ["male", "female", "other"] as const`
  - `HEALTH_GOAL_VALUES = ["lose", "maintain", "gain"] as const`
  - `ACTIVITY_LEVEL_VALUES = ["sedentary", "light", "moderate", "active", "very_active"] as const`
  - `MEAL_TYPE_VALUES = ["breakfast", "lunch", "dinner", "snack"] as const`
  - `ACTIVITY_TYPE_VALUES = ["walking", "jogging", "running", "cycling", "gym", "yoga", "swimming", "other"] as const`
  - `INTENSITY_VALUES = ["low", "moderate", "high"] as const`
  - `FOOD_BASE_UNIT_VALUES = ["g", "ml"] as const`
  - `FOOD_CATEGORY_VALUES` (grain, dal_legume, vegetable, fruit, dairy, egg, meat, seafood, snack, sweet, beverage, fast_food, other)
  - `UNIT_SYSTEM_VALUES = ["metric"] as const` (imperial reserved for a later spec)
  - `HEALTH_RANGE_VALUES = ["1d", "3d", "5d", "7d", "14d", "30d"] as const`
  - Human labels for every value (`MEAL_TYPE_LABELS`, `ACTIVITY_TYPE_LABELS`, …).
- [x] Export types from the arrays (`type HealthGoal = (typeof HEALTH_GOAL_VALUES)[number]`).
- [x] Add `HEALTH_RANGE_DAYS: Record<HealthRange, number>` used by the aggregation layer.
- [x] Keep icons out of this file; icons live in the UI metric registry.

**Acceptance criteria**

- [x] `health-schema.ts` imports the value arrays instead of re-declaring them.
- [x] No UI file hard-codes a raw enum string such as `"breakfast"`. _(no health UI exists yet; a grep of `app/`, `components/` and `hooks/` finds no raw health enum strings)_
- [x] `tsc --noEmit` passes.

**Validation / edge cases**

- Adding a value later requires a Drizzle migration for the Postgres enum; the checklist must mention it.
- Do not use a Postgres enum for `food category`; keep it `text` with a Zod enum so importing new categories does not require a migration.

---

### HT-DB-02 · HealthProfile table

- **Spec:** Health Database & Data Model
- **Sub-issue:** HealthProfile table
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** HT-DB-01

**Description**

One row per account holding body stats, goal, and computed targets. The row is created by the onboarding flow (spec 3) and edited on `/health/settings`.

**Tasks**

- [x] Add `healthProfiles` (`"HealthProfile"`) with:
  - `id` text PK, `userId` text NOT NULL UNIQUE FK `user.id` ON DELETE CASCADE
  - `dateOfBirth` date nullable (onboarding completes it)
  - `sex` text NOT NULL default `"male"`
  - `heightCm` real NOT NULL
  - `currentWeightKg` real
  - `targetWeightKg` real
  - `activityLevel` text NOT NULL default `"moderate"`
  - `goal` text NOT NULL default `"maintain"`
  - `weeklyRateKg` real NOT NULL default `0.5`
  - `calorieTarget` integer
  - `proteinTargetG`, `carbTargetG`, `fatTargetG`, `fiberTargetG`, `sugarLimitG` integer
  - `waterTargetMl` integer NOT NULL default 3000
  - `stepTarget` integer NOT NULL default 8000
  - `unitSystem` text NOT NULL default `"metric"`
  - `onboardingCompletedAt` timestamp
  - `createdAt`, `updatedAt` (same `$onUpdate` pattern as the rest of the schema)
- [x] Add `HealthProfile_userId_key` unique constraint and `HealthProfile_userId_idx` index. _(The unique constraint's own index serves userId lookups, so no separate `_idx` was added.)_
- [x] Add money-safe numeric checks: height 50–300 cm, weight 20–400 kg, targets > 0.
- [x] Add `healthProfilesRelations` → `user`.
- [x] Document that profile creation is idempotent (`INSERT … ON CONFLICT (userId) DO NOTHING`).

**Acceptance criteria**

- [x] Two concurrent onboarding submits cannot create two profiles. _(enforced by the `HealthProfile_userId_key` unique constraint; a duplicate insert with `ON CONFLICT DO NOTHING` was verified to be a no-op)_
- [x] Deleting a user removes the profile.
- [x] `db.query.healthProfiles.findFirst({ where: eq(userId) })` works.

**Validation / edge cases**

- `dateOfBirth` can be null while onboarding is in progress.
- Targets may be null until the calculation runs; every consumer must fall back to defaults or "not set" UI.
- Never accept `userId` from the client; load it from `getCurrentUserId()`.

---

### HT-DB-03 · Food catalog and import batches

- **Spec:** Health Database & Data Model
- **Sub-issue:** Food catalog and import batches
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** HT-DB-01

**Description**

The catalog stores nutrition **per 100 base units** (g for solids, ml for liquids) so quantity math is one multiplication. Custom foods created by a user are stored in the same table with `ownerUserId` set.

**Tasks**

- [x] Add `foodItems` (`"FoodItem"`):
  - `id` text PK
  - `name` text NOT NULL
  - `nameNormalized` text NOT NULL (lowercase, trimmed, punctuation collapsed)
  - `brand` text nullable
  - `category` text NOT NULL default `"other"`
  - `cuisine` text NOT NULL default `"indian"`
  - `baseUnit` text NOT NULL default `"g"` (`g` | `ml`)
  - `servingLabel` text (e.g. `"1 roti"`)
  - `servingSizeG` real (grams or ml per piece)
  - `calories` real NOT NULL default 0
  - `proteinG`, `carbsG`, `sugarG`, `fatG`, `saturatedFatG`, `transFatG`, `fiberG` real NOT NULL default 0
  - `sodiumMg`, `potassiumMg`, `calciumMg`, `ironMg`, `magnesiumMg`, `zincMg` real NOT NULL default 0
  - `vitaminAMcg`, `vitaminCMg`, `vitaminDMcg`, `vitaminB12Mcg`, `folateMcg` real NOT NULL default 0
  - `source` text, `sourceRef` text
  - `isVerified` boolean NOT NULL default false
  - `ownerUserId` text nullable FK `user.id` ON DELETE CASCADE (null = global catalog)
  - `searchText` text NOT NULL (name + brand + aliases, lowercase)
  - `createdAt`, `updatedAt`
- [x] Add `foodImportBatches` (`"FoodImportBatch"`):
  - `id`, `userId` FK cascade, `fileName` text, `format` text, `totalRows`, `insertedRows`, `updatedRows`, `skippedRows`, `errorRows` integer, `status` text (`completed` | `failed`), `errors` jsonb, `createdAt`.
- [x] Add indexes:
  - `FoodItem_nameNormalized_idx`
  - `FoodItem_ownerUserId_idx`
  - `FoodItem_category_idx`
  - `FoodImportBatch_userId_createdAt_idx`
- [x] Add a unique index for global catalog dedupe: `(nameNormalized, coalesce(brand, '')) WHERE ownerUserId IS NULL` via raw SQL in the migration. _(declared in the schema as an expression index, so drizzle-kit generates the SQL and `db:push` never drops it)_
- [x] Add `foodItemsRelations` and `foodImportBatchesRelations`.

**Acceptance criteria**

- [x] A global food and two different users' custom foods can share the same name.
- [x] Deleting a user deletes only their custom foods, never global rows.
- [x] No row can have negative nutrient values (DB check + Zod). _(DB check done; the Zod schema is part of HT-VALID-01 in spec 10)_

**Validation / edge cases**

- Per-100 values are the source of truth; a 40 g roti is `calories * 0.4`.
- `servingSizeG` is needed for the `piece` unit; foods without it cannot be logged as pieces.
- `baseUnit = "ml"` foods use the same math (per 100 ml).
- Keep `transFatG` even if most rows leave it at 0; it displays as "—".

---

### HT-DB-04 · Meal logs and food entries with nutrient snapshots

- **Spec:** Health Database & Data Model
- **Sub-issue:** Meal logs and food entries with nutrient snapshots
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** HT-DB-03

**Description**

A `MealLog` groups entries for one meal on one date. A `FoodEntry` stores both the raw quantity and the computed nutrients at insert time. The snapshot is mandatory: the dashboard must render correctly even if the source food row is later edited or deleted.

**Tasks**

- [x] Add `mealLogs` (`"MealLog"`):
  - `id`, `userId` FK cascade, `logDate` date NOT NULL, `mealType` text NOT NULL
  - `notes` text, `createdAt`, `updatedAt`
  - index `MealLog_userId_logDate_idx`
- [x] Add `foodEntries` (`"FoodEntry"`):
  - `id`, `userId` FK cascade
  - `mealLogId` text NOT NULL FK `MealLog.id` ON DELETE CASCADE
  - `foodItemId` text nullable FK `FoodItem.id` ON DELETE SET NULL
  - `foodName`, `brand` snapshots
  - `quantity` real NOT NULL, `unit` text NOT NULL (`g` | `ml` | `piece`)
  - `quantityInBase` real NOT NULL (g or ml after conversion)
  - `calories` real NOT NULL
  - `proteinG`, `carbsG`, `sugarG`, `fatG`, `saturatedFatG`, `transFatG`, `fiberG` real NOT NULL default 0 _(`transFatG` added so the snapshot covers every catalog macro)_
  - `sodiumMg`, `potassiumMg`, `calciumMg`, `ironMg`, `magnesiumMg`, `zincMg` real NOT NULL default 0
  - `vitaminAMcg`, `vitaminCMg`, `vitaminDMcg`, `vitaminB12Mcg`, `folateMcg` real NOT NULL default 0
  - `createdAt`
  - index `FoodEntry_mealLogId_idx`, `FoodEntry_userId_createdAt_idx`
- [x] Add `mealLogsRelations` (entries) and `foodEntriesRelations` (meal, foodItem).
- [x] Add DB checks: `quantity > 0`, `quantityInBase > 0`, `calories >= 0`.

**Acceptance criteria**

- [x] Deleting a meal log deletes its entries.
- [x] Deleting a catalog item keeps its entries (snapshot intact, `foodItemId` becomes null).
- [x] Dashboard totals can be computed from `FoodEntry` alone, without joining `FoodItem`.

**Validation / edge cases**

- Entries are inserted inside the same transaction as the meal log and the nutrient calculation.
- A meal may contain the same food twice (two rotis as separate rows); do not add a unique constraint.
- `quantityInBase` for `piece` uses `quantity * servingSizeG`; if `servingSizeG` is null, reject the entry.

---

### HT-DB-05 · Water, activity, and body metric tables

- **Spec:** Health Database & Data Model
- **Sub-issue:** Water, activity, and body metric tables
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** HT-DB-01

**Description**

One table per logged domain, all keyed by `userId` and a calendar date so range aggregation is a simple `BETWEEN` filter.

**Tasks**

- [x] Add `waterLogs` (`"WaterLog"`): `id`, `userId` FK cascade, `logDate` date NOT NULL, `amountMl` integer NOT NULL, `loggedAt` timestamp default now, `createdAt`; index `(userId, logDate)`, check `amountMl between 1 and 5000`.
- [x] Add `activityLogs` (`"ActivityLog"`):
  - `id`, `userId` FK cascade, `logDate` date NOT NULL
  - `type` text NOT NULL
  - `steps` integer, `durationMin` integer, `distanceKm` real
  - `intensity` text NOT NULL default `"moderate"`
  - `caloriesBurned` integer
  - `notes` text, `createdAt`, `updatedAt`
  - index `(userId, logDate)`, checks for non-negative values
- [x] Add `bodyMetrics` (`"BodyMetric"`):
  - `id`, `userId` FK cascade, `logDate` date NOT NULL
  - `weightKg` real NOT NULL
  - `bodyFatPct`, `waistCm`, `chestCm`, `hipCm` real nullable
  - `notes` text, `createdAt`
  - unique `(userId, logDate)` so a second weigh-in on the same day upserts
  - check `weightKg between 20 and 400`
- [x] Add relations for all three tables to `user`.

**Acceptance criteria**

- [x] Water quick-adds create separate rows (15 × 250 ml is visible as 15 events).
- [x] Activity rows can represent steps-only (`steps` set, `durationMin` null) or a timed workout.
- [x] A second body metric for the same day updates the existing row instead of failing.

**Validation / edge cases**

- `logDate` is a calendar date in the user's local day; the server receives it as `YYYY-MM-DD`.
- Steps and duration may both be set for a walk; consistency is enforced in spec 10.
- Body metrics is the only table with a per-day unique constraint.

---

### HT-DB-06 · Constraints, indexes, and relation wiring

- **Spec:** Health Database & Data Model
- **Sub-issue:** Constraints, indexes, and relation wiring
- **Type:** Backend / DB
- **Priority:** P0
- **Depends on:** HT-DB-02, HT-DB-03, HT-DB-04, HT-DB-05

**Description**

Harden the schema and make sure Drizzle's relational query builder can traverse every relationship used by the data layer.

**Tasks**

- [x] Add indexes used by the dashboard and detail pages:
  - `FoodEntry (userId, createdAt)` for history
  - `MealLog (userId, logDate)` for range joins
  - `WaterLog (userId, logDate)`
  - `ActivityLog (userId, logDate)`
  - `BodyMetric (userId, logDate)` _(served by the `BodyMetric_userId_logDate_key` unique constraint's index)_
- [x] Add `check()` constraints for positive quantities and bounded ranges listed in HT-DB-02/03/05.
- [x] Add `pg_trgm` extension and a GIN index on `FoodItem.searchText` for search:
  ```sql
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX "FoodItem_searchText_trgm_idx"
    ON "FoodItem" USING gin ("searchText" gin_trgm_ops);
  ```
- [x] Wire relations: `user` ← profile/meal/water/activity/body/custom foods; `mealLogs` ↔ `foodEntries`; `foodItems` ↔ `foodEntries`.
- [x] Re-export everything from `lib/db/schema.ts`.
- [x] Document cascade behavior in the section comment at the top of `health-schema.ts`.

**Acceptance criteria**

- [x] `drizzle-kit generate` produces no unexpected diffs after the migration is applied.
- [x] Query plans use the user/date indexes for 30-day reads (verified with `EXPLAIN`).
- [x] Deleting a user leaves no orphan health rows.

**Validation / edge cases**

- `CREATE EXTENSION` needs database privileges; if unavailable, fall back to a plain B-tree index and document the degraded search.
- Index names must match the existing snake/Pascal style used in `lib/db/schema.ts`.

---

### HT-DB-07 · Migration, apply script, and seed verification

- **Spec:** Health Database & Data Model
- **Sub-issue:** Migration, apply script, and seed verification
- **Type:** Backend / DB / DevOps
- **Priority:** P0
- **Depends on:** HT-DB-06

**Description**

Ship the schema as a repeatable migration and prove it works on an empty database and on the existing dev database.

**Tasks**

- [x] Run `npm run db:generate` to create `drizzle/0005_health_module.sql`; review it for the trigram extension and partial unique index.
- [x] Add `scripts/apply-health-schema.mjs` following `scripts/apply-teams-schema.mjs` (idempotent statements, `node --env-file=.env`).
- [x] Add `npm run db:health` script pointing at the apply script.
- [x] Add `scripts/seed-health-foods.ts` with 15–25 common foods (roti, steamed rice, dal, idli, dosa, poha, paneer, curd, chai, banana, samosa, veg biryani, etc.) using realistic per-100 values.
- [x] Add `npm run db:seed:health` script (`tsx scripts/seed-health-foods.ts`).
- [ ] Verify:
  - fresh DB → generate/apply → seed → query dashboard totals _(pending: not yet run on an empty database)_
  - existing DB with users → apply → no data loss _(done: row counts of existing tables unchanged)_
  - delete a test user → all health rows cascade _(done: `npm run db:health:verify`)_
- [x] Document the commands in the PR description and this spec.

**Acceptance criteria**

- [x] `drizzle/meta/_journal.json` contains entry `0005`.
- [x] Running the apply script twice succeeds.
- [x] Seed script is idempotent (upsert by normalized name + brand).
- [x] Rollback steps are documented (drop tables in dependency order + `pg_trgm` only if no other feature uses it).

**Validation / edge cases**

- Do not seed by truncating tables; upsert so re-running is safe.
- Seed values are dev fixtures only; real imported data lives in `FoodItem` via spec 4.
- Keep the migration additive; no existing table is altered.

### Commands & rollback

| Command | What it does |
|---|---|
| `npm run db:generate` | Regenerate migrations from `lib/db/schema.ts` (should report no changes) |
| `npm run db:health` | Apply `drizzle/0005_health_module.sql` statement by statement; idempotent (`node --env-file=.env scripts/apply-health-schema.mjs`) |
| `npm run db:seed:health` | Upsert the 24 dev-fixture global foods; idempotent (`tsx --env-file=.env scripts/seed-health-foods.ts`) |
| `npm run db:health:verify` | Constraint, upsert, cascade, relational-query and index checks inside a temporary user that is always deleted (`tsx --env-file=.env scripts/verify-health-schema.ts`) |

Order on a new database: `db:health` → `db:seed:health` → `db:health:verify`.

Rollback (dependency order; drop `pg_trgm` only if no other feature uses it):

```sql
DROP TABLE IF EXISTS "FoodEntry", "MealLog", "FoodImportBatch", "FoodItem",
  "WaterLog", "ActivityLog", "BodyMetric", "HealthProfile";
DROP EXTENSION IF EXISTS pg_trgm;
```

Then delete `drizzle/0005_health_module.sql`, `drizzle/meta/0005_snapshot.json` and the `0005` entry in `drizzle/meta/_journal.json`.

## 5. Out of scope

- Dashboard queries, UI, server actions (specs 3–9).
- CSV/JSON parsing details (spec 4).
- Target formulas (spec 3) - this spec only stores the target columns.
- Multi-profile/family accounts.

## 6. Definition of done

- [ ] All seven sub-issues complete. _(HT-DB-07 waits on the fresh-DB run)_
- [ ] Migration applied on a fresh database and the current dev database. _(dev DB done; fresh DB pending)_
- [x] `db.query.*` works for every new table.
- [x] Cascade and unique constraints verified with a script or SQL checks.
- [ ] Seed data visible through Drizzle Studio. _(seed verified by query; Studio not opened)_
- [x] Spec 2 can start without further schema changes.
