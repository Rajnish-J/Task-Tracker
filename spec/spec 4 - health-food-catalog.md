---
spec: "Health Food Catalog & Search"
slug: health-food-catalog
module: health
status: draft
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

- [ ] Create `lib/health/food-import.ts`:
  - `parseFoodImport(input: string, format: "csv" | "json", sourceUnitHints?)`
  - `normalizeHeader(header)` — lowercase, trim, replace spaces/punctuation with `_`, apply synonym map
  - `normalizeFoodRow(row)` — trim strings, parse numbers, handle `"—"`, `""`, `"NA"`, `"tr"` (trace → 0)
  - `validateFoodRow(row)` — Zod schema from spec 10
  - `normalizeFoodName(name)` — lowercase, collapse whitespace, strip punctuation for dedupe
  - returns `{ rows: NormalizedFoodRow[]; errors: ImportRowError[]; summary }`
- [ ] CSV parsing: implement a small RFC-4180-compatible parser (quoted fields, escaped quotes, CRLF) or add `csv-parse` if the team prefers a dependency. Do not use naive `split(",")`.
- [ ] JSON parsing: accept an array or `{ foods: [...] }`.
- [ ] Map categories to the canonical enum; unknown → `other`.
- [ ] Infer `baseUnit` from the column (`ml`/`l` → `ml`) or default `g`.
- [ ] Coerce `1 l` → `1000 ml`, `1 kg` → `1000 g`.
- [ ] Build `searchText` = `name + brand + aliases + cuisine`.
- [ ] Cap input at 5 MB and 5,000 rows with a clear error.

**Acceptance criteria**

- [ ] Parses the sample file above with zero errors.
- [ ] Handles quoted commas, CRLF, BOM, and blank lines.
- [ ] Reports row number and field for every error.
- [ ] Trace values become 0, not `null`.
- [ ] Unit tests cover CSV, JSON, synonyms, and malformed rows.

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

- [ ] Create `lib/health/food-import-service.ts` with `importFoodRows(rows, { userId, fileName, format })`.
- [ ] Dedupe key: `nameNormalized + (brand ?? "")` for global rows; custom rows are scoped by `ownerUserId`.
- [ ] Use one transaction per batch (or chunked transactions of 500 rows) with `INSERT … ON CONFLICT`.
- [ ] Update rules:
  - imported row over imported row: update nutrient values
  - imported row over user custom row: do not overwrite; count as skipped
  - user custom row over global: user row wins in search
- [ ] Write a `FoodImportBatch` row with `insertedRows`, `updatedRows`, `skippedRows`, `errorRows`, `status`, and the first 100 errors as JSON.
- [ ] Set `source`, `sourceRef`, `isVerified` from the file; default `isVerified=false`.
- [ ] Return a serializable report to the caller.
- [ ] Add `deleteFoodImportBatch` only if it also removes nothing from the catalog (batches are audit logs).

**Acceptance criteria**

- [ ] Running the same import twice yields 0 inserted and all updated on the second run.
- [ ] A failed batch rolls back its rows and records `status: "failed"`.
- [ ] Custom foods are never overwritten by a bulk import.
- [ ] The report totals equal the batch row.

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

- [ ] Add `tsx` as a devDependency (only if not already available) so the script can import TS modules with `@/` aliases.
- [ ] `scripts/import-health-foods.ts`:
  - reads `--file`, `--format` (default from extension), `--user <email|id>` (optional; required for custom ownership)
  - when no user is supplied, imports as global catalog (`ownerUserId = null`)
  - calls `parseFoodImport` + `importFoodRows`
  - prints a table: total, inserted, updated, skipped, errors
  - exits non-zero when `errorRows > 0` in `--strict` mode
- [ ] `scripts/seed-health-foods.ts` imports the fixture file from `data/health/foods.sample.csv` (add it to the repo).
- [ ] npm scripts:
  ```json
  "db:import:health-foods": "tsx scripts/import-health-foods.ts",
  "db:seed:health-foods": "tsx scripts/seed-health-foods.ts"
  ```
- [ ] Document usage in this spec and the PR:
  ```
  npm run db:import:health-foods -- --file ./ref/indian-foods.csv --strict
  ```
- [ ] Support `.csv` and `.json`; reject other extensions with a clear message.

**Acceptance criteria**

- [ ] Script imports the sample file into an empty database.
- [ ] Script is idempotent on re-run.
- [ ] `--strict` fails the process on any row error.
- [ ] Works with the existing `.env` (`DATABASE_URL`).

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

- [ ] Page (server): load the last 10 `FoodImportBatch` rows and total food count; pass to the client.
- [ ] `components/health/food-import-panel.tsx`:
  - file input (`.csv`, `.json`) + textarea paste
  - format selector (auto-detect but overrideable)
  - "Preview" → server action `previewFoodImport(formData)` returns parsed rows (first 25), summary, and errors (first 50)
  - preview table with name, category, kcal, macros, base unit, status
  - "Import N foods" → `commitFoodImport(formData)` using a hidden token/rows payload
  - progress state + result card (inserted/updated/skipped/errors)
  - import history table (date, file, counts, status)
- [ ] Server actions in `app/health-actions.ts` or `app/(workspace)/(health)/actions.ts`:
  - `previewFoodImport` — parse only, no writes, 2 MB cap
  - `commitFoodImport` — re-parse the original payload, never trust client-transformed rows
- [ ] Use `ActionForm` + `SubmitButton` where possible; use `useActionState`-style local state only for the two-step preview.
- [ ] Show inline Zod errors in the preview, not just a toast.

**Acceptance criteria**

- [ ] Preview never writes to the database.
- [ ] Commit writes only the previewed rows and shows the same counts.
- [ ] A malformed file produces a readable error summary.
- [ ] Works on mobile (stacked panels, horizontal scroll only for the preview table).
- [ ] Import history updates after commit.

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

- [ ] `app/api/health/foods/search/route.ts` (GET):
  - `q` required, trimmed, min 2 chars, max 80
  - `limit` default 12, max 25
  - resolves `userId` via `getCurrentUserId()`
  - filters: `ownerUserId IS NULL OR ownerUserId = userId`
  - ranking: exact prefix > trigram similarity (`similarity(nameNormalized, q)`) > `ILIKE %q%`, then shorter names first
  - returns `{ id, name, brand, category, baseUnit, servingLabel, servingSizeG, calories, proteinG, carbsG, sugarG, fatG, fiberG }`
  - `Cache-Control: no-store`
- [ ] Use `sql` template for `similarity()`; ensure the GIN trigram index is used.
- [ ] Escape `%` and `_` in the ILIKE fallback.
- [ ] Return `[]` for `< 2` chars rather than a 400 so the client can debounce cleanly.
- [ ] Rate-limit per user in memory (e.g. 30 requests / 10 s) to protect the DB from keystroke floods.
- [ ] Add a `createCustomFood` server action (name, base unit, per-100 nutrients, serving size) with the same validation.
- [ ] Add unit tests for ranking with fixtures: "roti", "rice", "chai", "paneer".

**Acceptance criteria**

- [ ] "rot" returns Roti before unrelated foods.
- [ ] User custom foods appear alongside global foods.
- [ ] Another user's custom food never appears.
- [ ] Search responds in < 150 ms on a 5,000-row catalog locally.
- [ ] Empty query returns `[]` without a 400.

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

- [ ] `components/health/food-search-combobox.tsx`:
  - debounced 250 ms fetch with `AbortController`
  - dropdown grouped by category, showing `name · brand`, `kcal / 100 g`, and serving hint
  - keyboard: arrows, Enter, Escape, Home/End; `aria-activedescendant`
  - loading spinner inside the input
  - "No matches — create a custom food" row at the bottom
  - recent foods (last 5) when the input is empty
- [ ] `components/health/food-quantity-input.tsx`:
  - numeric input + unit select (`g`, `ml`; `piece` when `servingSizeG` exists)
  - defaults: 100 g/ml, or 1 piece
  - shows live preview: kcal, P/C/F, sugar, fiber
  - quick chips: `50 g`, `100 g`, `1 katori`, `1 piece` when applicable
- [ ] Calculation helper `lib/health/calculations.ts`:
  ```ts
  scaleNutrients(food, quantity, unit) -> {
    quantityInBase, calories, proteinG, carbsG, sugarG, fatG, saturatedFatG,
    fiberG, sodiumMg, ...
  }
  ```
  - `piece`: `quantity * servingSizeG`
  - `g`/`ml`: must match the food's base unit; if mismatched, block and explain
- [ ] On select, emit the full food + quantity to the parent meal composer (spec 5).
- [ ] Do not let the user submit a row with quantity ≤ 0 or no food selected.

**Acceptance criteria**

- [ ] Typing "dal" shows suggestions within 300 ms of the last keystroke.
- [ ] Selecting Roti + 2 pieces computes 80 g and the correct kcal (using serving size).
- [ ] Switching units recalculates the preview instantly.
- [ ] Keyboard-only selection works end to end.
- [ ] A food with `baseUnit: "ml"` cannot be logged in grams without a conversion message.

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

- [ ] Parser, persistence, script, upload screen, search API, and combobox complete.
- [ ] Sample Indian food file imports with a clean report.
- [ ] Re-import is idempotent.
- [ ] Search is fast, scoped per user, and keyboard accessible.
- [ ] Unit tests for parser and calculator pass.
- [ ] A full manual flow works: import → search → select → quantity → computed nutrients.
