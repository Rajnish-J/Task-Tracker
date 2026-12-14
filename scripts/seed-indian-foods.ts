// Loads data/health/indian_foods.json (≈5,000 Indian and other foods) into the
// GLOBAL food catalog, so every user can search and log them.
//
// Only what the file has is stored: calories, protein, carbs, fat and (for
// some foods) fiber per 100 g, plus local names, aliases, veg/non-veg and
// named servings. Nutrients a food has no value for are recorded as missing
// (FoodItem.providedNutrients) and hidden in the app rather than shown as 0.
//
// Safe to re-run: rows are matched by name + brand and updated in place, and
// a food someone corrected in the app (FoodItem.editedAt) is never overwritten.
//
// Run with:  npm run db:seed:indian-foods
// Requires the schema first (migration 0009):  npm run db:health
import { resolve } from "node:path";

import { run } from "./import-health-foods";

// tsx runs these scripts as CommonJS (no "type": "module"), so __dirname
// rather than import.meta.url.
const FILE = resolve(__dirname, "../data/health/indian_foods.json");

run(["--file", FILE, "--source", "Indian foods dataset", "--strict"])
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
