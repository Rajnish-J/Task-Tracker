import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

// Unit tests for pure logic (health calculations, parsing, validation, rules).
// They never touch the database; the integration suite under
// lib/health/__tests__/integration is skipped unless TEST_DATABASE_URL is set.
//
// `npm run test:coverage` enforces spec 10's 80% line coverage on the health
// logic that every write depends on, finance spec 3's 95% on the ledger
// and money helpers (the carry-forward engine every finance page reads), and
// finance spec 13's 90% on the import classifier and parsers and the finance
// schemas, rules and errors.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["lib/**/__tests__/**/*.test.ts"],
    exclude: ["node_modules/**", "mobile/**"],
    coverage: {
      provider: "v8",
      include: [
        "lib/api/handler.ts",
        "lib/api/auth.ts",
        "lib/api/meta.ts",
        "lib/security/crypto.ts",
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
        "lib/finance/schemas.ts",
        "lib/finance/rules.ts",
        "lib/finance/errors.ts",
        "lib/finance/import/checkpoints.ts",
        "lib/finance/import/monthly-sheets.ts",
        "lib/finance/import/money-manager.ts",
      ],
      reporter: ["text-summary", "text"],
      thresholds: {
        lines: 80,
        perFile: true,
        "lib/finance/{ledger,money,reconcile}.ts": { lines: 95 },
        // Finance spec 13: the import classifier and parsers.
        "lib/finance/import/{checkpoints,monthly-sheets,money-manager}.ts": { lines: 90 },
        "lib/finance/{schemas,rules,errors}.ts": { lines: 90 },
        // Android spec 2: the crypto core.
        "lib/security/crypto.ts": { lines: 95 },
      },
    },
  },
});
