import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests for pure logic (health calculations, parsing, validation, rules).
// They never touch the database; the integration suite under
// lib/health/__tests__/integration is skipped unless TEST_DATABASE_URL is set.
//
// `npm run test:coverage` enforces spec 10's 80% line coverage on the health
// logic that every write depends on, and finance spec 3's 95% on the ledger
// and money helpers (the carry-forward engine every finance page reads).
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/__tests__/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: [
        "lib/health/calculations.ts",
        "lib/health/food-import.ts",
        "lib/health/validation.ts",
        "lib/health/rules.ts",
        "lib/health/range.ts",
        "lib/health/errors.ts",
        "lib/finance/ledger.ts",
        "lib/finance/money.ts",
        "lib/finance/reconcile.ts",
        "lib/finance/overview.ts",
        "lib/finance/budgets.ts",
        "lib/finance/recurring.ts",
        "lib/finance/undo-token.ts",
        "lib/finance/transaction-form.ts",
        "lib/finance/transaction-filters.ts",
        "lib/finance/bulk-selection.ts",
      ],
      reporter: ["text-summary", "text"],
      thresholds: {
        lines: 80,
        perFile: true,
        "lib/finance/{ledger,money,reconcile}.ts": { lines: 95 },
      },
    },
  },
});
