// The whole environment of the app under test. Apart from the test database,
// every value is a throwaway, and all of them override whatever .env holds, so
// the browser tests never reach the live database or a real AI provider.
import { testDatabaseUrl } from "./test-database.mjs";

// Set E2E_PORT, with a TEST_DATABASE_URL of its own, to run two halves of the
// tests side by side (after one build, with E2E_SKIP_BUILD).
export const PORT = Number(process.env.E2E_PORT) || 3100;
export const BASE_URL = `http://localhost:${PORT}`;

export const STORAGE_STATE = `e2e/.auth/user-${PORT}.json`;

const DATABASE_URL = testDatabaseUrl();

export const APP_ENV: Record<string, string> = {
  DATABASE_URL,
  DATABASE_URL_ADMIN: DATABASE_URL,
  // Run the tests again with DB_ONE_TRIP=1 to cover lib/db/one-trip.ts.
  DB_ONE_TRIP: process.env.DB_ONE_TRIP ?? "",
  CHAT_SCRIPTED_AI: "1",
  GROQ_API_KEY: "scripted",
  GROQ_MODEL: "openai/gpt-oss-120b",
  GEMINI_API_KEY: "scripted",
  BETTER_AUTH_SECRET: "e2e-only-secret-e2e-only-secret-e2e",
  BETTER_AUTH_URL: BASE_URL,
  GOOGLE_CLIENT_ID: "e2e",
  GOOGLE_CLIENT_SECRET: "e2e",
  // 32 zero bytes: a test key that protects nothing.
  ENCRYPTION_MASTER_KEY_V1: Buffer.alloc(32).toString("base64"),
};
