// Dev seed for the global food catalog (spec 1 HT-DB-07, spec 4 HT-FOOD-03).
// Imports data/health/foods.sample.csv through the same parser and upsert as
// any other import, so re-running is safe: rows are matched by name + brand
// and updated in place, never duplicated.
//
// The 24 foods are dev fixtures: values per 100 g (or 100 ml) approximated
// from IFCT 2017 / USDA FoodData Central for typical home recipes, written for
// this repo (no third-party dataset is committed).
//
// Run with:  npm run db:seed:health-foods   (alias: npm run db:seed:health)
// Requires the schema first:  npm run db:health
import { resolve } from "node:path";

import { run } from "./import-health-foods";

// tsx runs these scripts as CommonJS (no "type": "module"), so __dirname
// rather than import.meta.url.
const SAMPLE = resolve(__dirname, "../data/health/foods.sample.csv");

run(["--file", SAMPLE, "--strict"])
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
