// npm run test:e2e — builds the app, empties the test database, loads the
// schema into it and runs Playwright. Extra arguments go to `playwright test`.
import { execSync, spawnSync } from "node:child_process";

import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

import { testDatabaseUrl } from "./test-database.mjs";

const url = testDatabaseUrl();
const env = {
  ...process.env,
  TEST_DATABASE_URL: url,
  DATABASE_URL: url,
  DATABASE_URL_ADMIN: url,
};

// Skipped when repeating a run against an unchanged app.
if (!process.env.E2E_SKIP_BUILD) execSync("npm run build", { stdio: "inherit", env });

// Printed from lib/db/schema.ts; drizzle-kit does not connect to do this.
const schema = execSync("npx drizzle-kit export", { encoding: "utf8", env });

neonConfig.webSocketConstructor = ws;
// CI's database sits behind a local proxy, as in lib/db/index.ts.
if (new URL(url).hostname === "db.localtest.me") {
  neonConfig.wsProxy = (host) => `${host}:4444/v2`;
  neonConfig.useSecureWebSocket = false;
  neonConfig.pipelineTLS = false;
  neonConfig.pipelineConnect = false;
}
const pool = new Pool({ connectionString: url });
await pool.query(
  `DROP SCHEMA public CASCADE; CREATE SCHEMA public; CREATE EXTENSION pg_trgm; ${schema}`,
);
await pool.end();

const run = spawnSync(
  process.execPath,
  ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)],
  { stdio: "inherit", env },
);
process.exit(run.status ?? 1);
