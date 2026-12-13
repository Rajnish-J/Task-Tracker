---
spec: "Health Food Catalog & Search"
slug: health-food-catalog
module: health
status: in-progress
branch: feat/health-tracker
order: 4
depends_on: ["health-database-and-data-model"]
---

# Spec: Health Food Catalog & Search

## 1. Context & goals

The user will source nutrition data for Indian foods (and occasional global foods) from the internet in **any format they receive it** — usually CSV or JSON. The app must:

1. Accept that data without hand-editing every row into TypeScript.
2. Normalize it to one internal contract: nutrients **per 100 g** (solids) or **per 100 ml** (liquids).
3. Let the user search the catalog while logging a meal and pick a suggestion.
4. Accept a quantity in grams, millilitres, or pieces, then compute the exact nutrients.
5. Allow user-created custom foods for dishes missing from the source.

Goals:

- An import that reports exactly what was inserted, updated, and rejected.
- Searchable Indian foods plus regional/English aliases.
- No trust in client-computed nutrition: the server recomputes from the catalog.
- Duplicate imports update rows instead of creating duplicates.

## 2. Import contract

The canonical CSV header (case-insensitive, synonyms accepted). One row per food.

```csv
name,brand,category,cuisine,base_unit,serving_label,serving_size,calories,protein,carbs,sugar,fat,saturated_fat,trans_fat,fiber,sodium,potassium,calcium,iron,magnesium,zinc,vitamin_a,vitamin_c,vitamin_d,vitamin_b12,folate,source,source_ref
Roti (whole wheat),,grain,indian,g,1 roti,40,297,9.5,46.4,2.1,7.5,3.7,0,9.7,2,300,38,2.9,114,0.8,0,0,0,0,14,IFCT 2017,page 42
Masala chai,,beverage,indian,ml,1 cup,150,52,1.4,6.3,6.0,1.8,1.1,0,0,12,48,20,0.2,5,0.1,20,0.2,0.2,0.1,1,home recipe,user note
```

JSON is an array of objects with the same keys.

**Accepted synonyms** (normalized by the parser):

| Internal | Synonyms |
|---|---|
| `name` | `food`, `food_name`, `item`, `dish` |
| `calories` | `energy_kcal`, `kcal`, `energy` |
| `protein` | `protein_g`, `protein_grams` |
| `carbs` | `carbohydrates`, `carbohydrate`, `carbs_g` |
| `sugar` | `sugars`, `total_sugar` |
| `fat` | `total_fat`, `fat_g` |
| `saturated_fat` | `sat_fat`, `saturated` |
| `fiber` | `dietary_fiber`, `fibre` |
| `sodium` | `sodium_mg`, `na` |
| `serving_size` | `serving_weight`, `piece_weight`, `serving_g` |
| `base_unit` | `unit`, `measure` |

Units are inferred from the header suffix (`_mg`/`_mcg`) when present; otherwise the import UI asks for the source unit. Vitamins are stored in **µg** (`mcg`), minerals in **mg**.

## 3. Sub-issues

### HT-FOOD-01 · Import parser and normalization library

- **Spec:** Health Food Catalog & Search
- **Sub-issue:** Import parser and normalization library
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-DB-03

**Description**

Create a pure TypeScript module that turns raw CSV/JSON into typed, validated rows. No database or React imports, so it runs in a server action and in a Node script.

**Tasks**

- [x] Create `lib/health/food-import.ts`:
  - `parseFoodImport(input: string, format: "csv" | "json", sourceUnitHints?)`
  - `normalizeHeader(header)` — lowercase, trim, replace spaces/punctuation with `_`, apply synonym map
  - `normalizeFoodRow(row)` — trim strings, parse numbers, handle `"—"`, `""`, `"NA"`, `"tr"` (trace → 0)
  - `validateFoodRow(row)` — Zod schema from spec 10 _(`foodItemSchema`, added to `lib/health/schemas.ts` now; spec 10 reuses it)_
  - `normalizeFoodName(name)` — lowercase, collapse whitespace, strip punctuation for dedupe
  - returns `{ rows: NormalizedFoodRow[]; errors: ImportRowError[]; summary }` _(plus `warnings`)_
- [x] CSV parsing: implement a small RFC-4180-compatible parser (quoted fields, escaped quotes, CRLF) or add `csv-parse` if the team prefers a dependency. Do not use naive `split(",")`. _(`lib/health/csv.ts`, no dependency; also detects `;` and tab delimiters)_
- [x] JSON parsing: accept an array or `{ foods: [...] }`.
- [x] Map categories to the canonical enum; unknown → `other`.
- [x] Infer `baseUnit` from the column (`ml`/`l` → `ml`) or default `g`.
- [x] Coerce `1 l` → `1000 ml`, `1 kg` → `1000 g`.
- [x] Build `searchText` = `name + brand + aliases + cuisine`. _(aliases come from an `aliases` column, split on `|` or `;`)_
- [x] Cap input at 5 MB and 5,000 rows with a clear error.

**Acceptance criteria**

- [x] Parses the sample file above with zero errors.
- [x] Handles quoted commas, CRLF, BOM, and blank lines.
- [x] Reports row number and field for every error.
- [x] Trace values become 0, not `null`.
- [x] Unit tests cover CSV, JSON, synonyms, and malformed rows.

**Validation / edge cases**

- Rows missing `name` or `calories` are errors, not skips.
- Negative numbers are errors; a row with all-zero nutrients is allowed but flagged `warning`.
- Values above physical limits (e.g. 900 kcal/100 g) are errors.
- Do not silently convert `kcal` to `kJ`; reject a column named `energy_kj` with a clear message.

---

### HT-FOOD-02 · Import persistence: dedupe, upsert, provenance

- **Spec:** Health Food Catalog & Search
- **Sub-issue:** Import persistence: dedupe, upsert, provenance
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-FOOD-01

**Description**

Persist parsed rows safely. Re-importing the same dataset must update values without duplicating foods, and each run must leave an audit row.

**Tasks**

- [x] Create `lib/health/food-import-service.ts` with `importFoodRows(rows, { userId, fileName, format })`. _(takes the whole parse result plus a `scope`: global or one owner)_
- [x] Dedupe key: `nameNormalized + (brand ?? "")` for global rows; custom rows are scoped by `ownerUserId`. _(new per-owner unique index, migration 0007)_
- [x] Use one transaction per batch (or chunked transactions of 500 rows) with `INSERT … ON CONFLICT`. _(one transaction per import, 500-row statements)_
- [x] Update rules:
  - imported row over imported row: update nutrient values
  - imported row over user custom row: do not overwrite; count as skipped _(a custom row is one made in the app, `source = "custom"`; global imports can't touch custom rows at all)_
  - user custom row over global: user row wins in search
- [x] Write a `FoodImportBatch` row with `insertedRows`, `updatedRows`, `skippedRows`, `errorRows`, `status`, and the first 100 errors as JSON.
- [x] Set `source`, `sourceRef`, `isVerified` from the file; default `isVerified=false`. _(plus an optional default source for rows without one)_
- [x] Return a serializable report to the caller.
- [x] Add `deleteFoodImportBatch` only if it also removes nothing from the catalog (batches are audit logs). _(not added; nothing needs it)_

**Acceptance criteria**

- [x] Running the same import twice yields 0 inserted and all updated on the second run.
- [x] A failed batch rolls back its rows and records `status: "failed"`. _(single transaction; the failure path isn't fault-injected in a test)_
- [x] Custom foods are never overwritten by a bulk import.
- [x] The report totals equal the batch row. _(and total = inserted + updated + skipped + errors; in-file duplicates count as skipped)_

**Validation / edge cases**

- Chunking must not leave a half-imported dataset without a failed batch record.
- Concurrent imports from two tabs: last write wins per row; the batch log keeps both.
- Keep existing `id`s stable so `FoodEntry.foodItemId` references do not churn.

---

### HT-FOOD-03 · Repo import script and npm command

- **Spec:** Health Food Catalog & Search
- **Sub-issue:** Repo import script and npm command
- **Type:** Backend / DevOps
- **Priority:** P0
- **Depends on:** HT-FOOD-02

**Description**

The user can drop a downloaded file in the repo and run one command. This is the primary path for a large initial dataset.

**Tasks**

- [x] Add `tsx` as a devDependency (only if not already available) so the script can import TS modules with `@/` aliases.
- [x] `scripts/import-health-foods.ts`: _(also `--source` and `--units`)_
  - reads `--file`, `--format` (default from extension), `--user <email|id>` (optional; required for custom ownership)
  - when no user is supplied, imports as global catalog (`ownerUserId = null`) _(the batch row then has `userId` NULL, migration 0007)_
  - calls `parseFoodImport` + `importFoodRows`
  - prints a table: total, inserted, updated, skipped, errors
  - exits non-zero when `errorRows > 0` in `--strict` mode _(and writes nothing)_
- [x] `scripts/seed-health-foods.ts` imports the fixture file from `data/health/foods.sample.csv` (add it to the repo). _(the 24 spec 1 fixtures; `db:seed:health` stays as an alias)_
- [x] npm scripts: _(with `--env-file=.env`, like the other DB scripts)_
  ```json
  "db:import:health-foods": "tsx scripts/import-health-foods.ts",
  "db:seed:health-foods": "tsx scripts/seed-health-foods.ts"
  ```
- [x] Document usage in this spec and the PR: _(see §6)_
  ```
  npm run db:import:health-foods -- --file ./ref/indian-foods.csv --strict
  ```
- [x] Support `.csv` and `.json`; reject other extensions with a clear message.

**Acceptance criteria**

- [x] Script imports the sample file into an empty database. _(run against the dev DB, where the 24 rows already existed, so it updated them; inserts were verified through other imports)_
- [x] Script is idempotent on re-run.
- [x] `--strict` fails the process on any row error.
- [x] Works with the existing `.env` (`DATABASE_URL`).

**Validation / edge cases**

- The script must not import as `ownerUserId = null` unless explicitly intended; log "global catalog" loudly.
- Large files stream or chunk; do not hold the whole file plus parsed rows twice for > 5 MB.
- Do not commit real third-party datasets unless their license allows it; document the source and license field.

---

### HT-FOOD-04 · In-app import screen

- **Spec:** Health Food Catalog & Search
- **Sub-issue:** In-app import screen
- **Type:** Frontend / Backend
- **Priority:** P1
- **Depends on:** HT-FOOD-02

**Description**

`/health/settings/foods` lets the user upload or paste a CSV/JSON file, preview the import, then commit it — no redeploy needed.

**Tasks**

- [x] Page (server): load the last 10 `FoodImportBatch` rows and total food count; pass to the client.
- [x] `components/health/food-import-panel.tsx`: _(history is its own server component, `food-import-history.tsx`)_
  - file input (`.csv`, `.json`) + textarea paste
  - format selector (auto-detect but overrideable)
  - "Preview" → server action `previewFoodImport(formData)` returns parsed rows (first 25), summary, and errors (first 50)
  - preview table with name, category, kcal, macros, base unit, status
  - "Import N foods" → `commitFoodImport(formData)` using a hidden token/rows payload
  - progress state + result card (inserted/updated/skipped/errors)
  - import history table (date, file, counts, status)
- [x] Server actions in `app/health-actions.ts` or `app/(workspace)/(health)/actions.ts`: _(`app/health-actions.ts`)_
  - `previewFoodImport` — parse only, no writes, 2 MB cap
  - `commitFoodImport` — re-parse the original payload, never trust client-transformed rows _(and refuse it unless it matches the preview's sha256)_
- [x] Use `ActionForm` + `SubmitButton` where possible; use `useActionState`-style local state only for the two-step preview. _(the two-step import uses transitions; the custom-food dialog uses `HealthForm`)_
- [x] Show inline Zod errors in the preview, not just a toast.

**Acceptance criteria**

- [x] Preview never writes to the database.
- [x] Commit writes only the previewed rows and shows the same counts.
- [x] A malformed file produces a readable error summary.
- [x] Works on mobile (stacked panels, horizontal scroll only for the preview table). _(built that way; not yet checked in a browser)_
- [x] Import history updates after commit. _(`revalidatePath`; the batch row was verified, not watched in a browser)_

**Validation / edge cases**

- Reject files > 2 MB in the browser and server.
- If the user edits the textarea after previewing, disable commit until they preview again.
- Double-submit protection while import is running.

---

### HT-FOOD-05 · Food search API

- **Spec:** Health Food Catalog & Search
- **Sub-issue:** Food search API
- **Type:** Backend
- **Priority:** P0
- **Depends on:** HT-DB-06

**Description**

A lightweight authenticated endpoint for the meal composer's autocomplete.

**Tasks**

- [x] `app/api/health/foods/search/route.ts` (GET):
  - `q` required, trimmed, min 2 chars, max 80
  - `limit` default 12, max 25
  - resolves `userId` via `getCurrentUserId()` _(reads the session directly and returns a JSON 401, since a fetch can't follow the login redirect; with no cookie at all, `proxy.ts` still redirects)_
  - filters: `ownerUserId IS NULL OR ownerUserId = userId`
  - ranking: exact prefix > trigram similarity (`similarity(nameNormalized, q)`) > `ILIKE %q%`, then shorter names first _(SQL fetches ≤ 60 candidates by ILIKE or `word_similarity` on `searchText`, where the GIN index is; `rankFoodMatches` orders exact > prefix > word/alias prefix > substring > fuzzy)_
  - returns `{ id, name, brand, category, baseUnit, servingLabel, servingSizeG, calories, proteinG, carbsG, sugarG, fatG, fiberG }` _(plus `isCustom`)_
  - `Cache-Control: no-store`
- [x] Use `sql` template for `similarity()`; ensure the GIN trigram index is used. _(both predicates are index-servable; at ≤ 5k rows the planner prefers a cheaper path)_
- [x] Escape `%` and `_` in the ILIKE fallback.
- [x] Return `[]` for `< 2` chars rather than a 400 so the client can debounce cleanly.
- [x] Rate-limit per user in memory (e.g. 30 requests / 10 s) to protect the DB from keystroke floods.
- [x] Add a `createCustomFood` server action (name, base unit, per-100 nutrients, serving size) with the same validation.
- [x] Add unit tests for ranking with fixtures: "roti", "rice", "chai", "paneer".

**Acceptance criteria**

- [x] "rot" returns Roti before unrelated foods.
- [x] User custom foods appear alongside global foods.
- [x] Another user's custom food never appears.
- [x] Search responds in < 150 ms on a 5,000-row catalog locally. _(the query runs in 16–20 ms on 5,019 visible rows; the round trip to the remote Neon dev DB adds ~250–500 ms)_
- [x] Empty query returns `[]` without a 400.

**Validation / edge cases**

- Aliases like "chapati" should match Roti; store them in `searchText`.
- Do not use `ILIKE '%q%'` alone on large datasets; trigram index first.
- Handle non-ASCII (Devanagari) input without crashing; normalization may be limited to Latin in v1.

---

### HT-FOOD-06 · Food search combobox and quantity calculator

- **Spec:** Health Food Catalog & Search
- **Sub-issue:** Food search combobox and quantity calculator
- **Type:** Frontend
- **Priority:** P0
- **Depends on:** HT-FOOD-05

**Description**

The core logging interaction: type, pick a suggestion, choose quantity/unit, see the computed nutrition before adding.

**Tasks**

- [x] `components/health/food-search-combobox.tsx`:
  - debounced 250 ms fetch with `AbortController`
  - dropdown grouped by category, showing `name · brand`, `kcal / 100 g`, and serving hint
  - keyboard: arrows, Enter, Escape, Home/End; `aria-activedescendant`
  - loading spinner inside the input
  - "No matches — create a custom food" row at the bottom
  - recent foods (last 5) when the input is empty
- [x] `components/health/food-quantity-input.tsx`:
  - numeric input + unit select (`g`, `ml`; `piece` when `servingSizeG` exists)
  - defaults: 100 g/ml, or 1 piece
  - shows live preview: kcal, P/C/F, sugar, fiber
  - quick chips: `50 g`, `100 g`, `1 katori`, `1 piece` when applicable _(the serving label, e.g. "1 katori" or "1 roti", and "2 pieces")_
- [x] Calculation helper `lib/health/calculations.ts`: _(returns `{ ok: false, reason, message }` instead of throwing)_
  ```ts
  scaleNutrients(food, quantity, unit) -> {
    quantityInBase, calories, proteinG, carbsG, sugarG, fatG, saturatedFatG,
    fiberG, sodiumMg, ...
  }
  ```
  - `piece`: `quantity * servingSizeG`
  - `g`/`ml`: must match the food's base unit; if mismatched, block and explain
- [x] On select, emit the full food + quantity to the parent meal composer (spec 5). _(`FoodQuantityInput` `onChange` gives `{ food, quantity, unit, scaled }`)_
- [x] Do not let the user submit a row with quantity ≤ 0 or no food selected.

**Acceptance criteria**

- [x] Typing "dal" shows suggestions within 300 ms of the last keystroke. _(250 ms debounce + the query; not timed in a browser, and the remote dev DB adds latency)_
- [x] Selecting Roti + 2 pieces computes 80 g and the correct kcal (using serving size).
- [x] Switching units recalculates the preview instantly. _(computed on every render; not yet clicked through)_
- [x] Keyboard-only selection works end to end. _(implemented; not yet clicked through in a browser)_
- [x] A food with `baseUnit: "ml"` cannot be logged in grams without a conversion message.

**Validation / edge cases**

- Rounding is display-only: show 1 decimal for macros, whole numbers for kcal.
- Very large quantities (> 5,000 g) are blocked client-side and server-side.
- If the search request fails, show an inline retry, not a toast storm.
- Custom food creation must return the new food and auto-select it.

## 4. Out of scope

- Meal log creation and detail pages (spec 5).
- Micronutrient RDA display (spec 5).
- Target calculation (spec 3).
- Barcode scanning or third-party API integrations.

## 5. Definition of done

- [x] Parser, persistence, script, upload screen, search API, and combobox complete.
- [x] Sample Indian food file imports with a clean report.
- [x] Re-import is idempotent.
- [x] Search is fast, scoped per user, and keyboard accessible. _(fast and scoped verified; keyboard use not yet clicked through)_
- [x] Unit tests for parser and calculator pass.
- [x] A full manual flow works: import → search → select → quantity → computed nutrients. _(each step verified through the API and server actions; not yet clicked through in a browser)_

## 6. Implementation notes

1. **Migration 0007** makes `FoodImportBatch.userId` nullable, so a CLI import into the global catalog still writes its audit row. It also adds `FoodItem_owner_nameNormalized_brand_key`: unique `(ownerUserId, nameNormalized, coalesce(brand, ''))` where `ownerUserId` is set, so custom foods dedupe per user.
2. **In-app imports go to the global catalog for everyone.** That was the product decision. Per-user custom foods come from the custom-food form, or from the CLI with `--user`.
3. **Custom foods are protected by `source = "custom"`.** The form sets it. An owner-scoped import updates its own earlier rows but skips any row with that source. An imported row whose source is literally `custom` is stored with no source.
4. **`--strict` is all-or-nothing:** any row error means nothing is written. Without it, valid rows are imported and the errors are reported.
5. **Duplicates in one file:** the last row with the same name and brand wins, and the earlier ones count as skipped. Postgres can't upsert the same row twice in one statement.
6. **Units.** A unit suffix on a header (`_mg`, `(µg)`) or on a value (`12 mg`) is converted to the column's unit. Columns without a suffix use the import screen's choice or `--units`, defaulting to the stored unit. Vitamin C is stored in mg (`vitaminCMg`), matching the schema; the other vitamins are in mcg. kJ columns are rejected.
7. **JSON objects may use different synonyms** (`kcal` in one, `energy_kcal` in the next). Only an object that gives the same field twice is rejected.
8. **Search** = candidate SQL (≤ 60 rows: `ILIKE` on `searchText` with escaped wildcards, or `q <% searchText`, both GIN-servable) + `rankFoodMatches` in TypeScript. Weak fuzzy-only matches (< 0.75) are dropped when something matched properly. A custom food hides its global twin. Without `pg_trgm` the search falls back to ILIKE.
9. **Rate limit**: 30 searches per 10 s per user, in memory per server instance (not shared across serverless instances).
10. **Import screen**: preview returns a sha256 of payload + format + source + units. Commit re-parses and must match it, so data edited after the preview is refused. `serverActions.bodySizeLimit` is 3 MB so 2 MB files fit.
11. **`normalizeFoodName`** keeps non-Latin combining marks (Devanagari vowel signs); Latin output is unchanged.
12. **The "Find a food" panel** on `/health/settings/foods` hosts the combobox, quantity input and custom-food dialog until spec 5's composer reuses them. Recent foods come from `FoodEntry`, so they stay empty until spec 5.

### Commands & rollback

| Command | What it does |
|---|---|
| `npm run db:health` | Applies 0005, 0006 and 0007; idempotent |
| `npm run db:seed:health-foods` | Imports `data/health/foods.sample.csv` into the global catalog (alias `db:seed:health`) |
| `npm run db:import:health-foods -- --file ./ref/indian-foods.csv --strict` | Imports a file into the global catalog; all-or-nothing |
| `npm run db:import:health-foods -- --file foods.json --user you@example.com` | Imports as one user's custom foods |
| `… --source "IFCT 2017" --units vitamin_a=mg,sodium=g` | Default source and units for columns without a suffix |
| `npm test` | Unit tests for parser, CSV, ranking, calculator and the rest |

Don't commit third-party datasets unless their license allows it. `foods.sample.csv` holds this repo's own approximations.

Rollback 0007 (delete batch rows with a null `userId` first):

```sql
DROP INDEX IF EXISTS "FoodItem_owner_nameNormalized_brand_key";
ALTER TABLE "FoodImportBatch" ALTER COLUMN "userId" SET NOT NULL;
```

### Verified

- `npm test` (129 tests), `npx tsc --noEmit` and `eslint` pass (one existing warning in `team-management-view.tsx`).
- `db:health` run twice (second run all SKIP), `db:health:verify` passes, `drizzle-kit generate` reports no changes.
- `db:seed:health-foods` run twice: 0 inserted, 24 updated, ids unchanged.
- With temporary users against the dev DB, all deleted afterwards (cascade checked):
  - `--strict` exits 1 and writes nothing; `.txt` is rejected
  - a non-strict import counts 4 total, 2 inserted, 1 skipped (the user's own custom Roti, untouched) and 1 error; the re-run gives 0 inserted and 2 updated
  - a JSON `{ foods }` file imports
  - user A's custom Roti hides the global one; user B sees only the global catalog
  - 4,990 synthetic rows import in one batch (~10 s to the remote DB); search queries run in 16–20 ms
- Against the dev server with a signed-in temporary account:
  - `/health/settings/foods` and `/health/settings` render
  - search returns `[]` for one character, Roti for "rot" and "chapati", sends `no-store`, gives 429 with `Retry-After` past 30 requests and a JSON 401 for a stale session
  - preview gives 3 ready and 1 error, and writes nothing
  - commit refuses edited data and otherwise writes the same counts plus one batch
  - a 2.3 MB payload passes the body limit and is refused by the 2 MB cap
  - `createCustomFood` creates a food, reports a duplicate name and returns inline field errors
- All boxes ticked when the PR was raised. Still to click through in a browser during review: combobox keyboard use, unit switching, the dialogs, drag-and-drop, and the mobile layout.
