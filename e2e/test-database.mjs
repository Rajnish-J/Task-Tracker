// The browser tests empty their database on every run, so it must be one that
// exists for nothing else: TEST_DATABASE_URL, named *_e2e.
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const dotenv = existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")) : {};

const name = (url) => new URL(url).pathname.slice(1);

export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL || dotenv.TEST_DATABASE_URL;
  if (!url) {
    throw new Error("Set TEST_DATABASE_URL to a separate database whose name ends in _e2e.");
  }
  const live = dotenv.DATABASE_URL && name(dotenv.DATABASE_URL);
  if (!name(url).endsWith("_e2e") || name(url) === live) {
    throw new Error(
      `Refusing to run against database "${name(url)}": the test database's name must end in _e2e.`,
    );
  }
  return url;
}
