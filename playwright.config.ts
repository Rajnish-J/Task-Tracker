import { defineConfig, devices } from "@playwright/test";

import { APP_ENV, BASE_URL, PORT, STORAGE_STATE } from "./e2e/env";

// Run through `npm run test:e2e`, which prepares the database first.
const storageState = STORAGE_STATE;

export default defineConfig({
  testDir: "./e2e",
  outputDir: `test-results/${PORT}`,
  // One test user and one database: tests take turns.
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // The database is remote, and every query is a round trip.
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: BASE_URL,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    { name: "desktop", use: { ...devices["Desktop Chrome"], storageState }, dependencies: ["setup"] },
    { name: "phone", use: { ...devices["Pixel 7"], storageState }, dependencies: ["setup"] },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `${BASE_URL}/login`,
    env: APP_ENV,
    timeout: 120_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
  },
});
