import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

// A "use server" file may only export async functions. `export type { X }` type
// checks and builds, but the bundler registers X as a server action, so loading
// the file throws "X is not defined" and every action on the page fails.
// Declaring a type in place (`export type X = ...`) is fine.
const root = fileURLToPath(new URL("../../", import.meta.url));

const serverFiles = ["app", "components", "lib"]
  .flatMap((dir) =>
    readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => path.join(dir, file)),
  )
  .filter((file) => /\.tsx?$/.test(file))
  .map((file) => ({ file, source: readFileSync(path.join(root, file), "utf8") }))
  .filter(({ source }) => /^["']use server["']/m.test(source));

describe('"use server" files', () => {
  it("are found", () => {
    expect(serverFiles.length).toBeGreaterThan(0);
  });

  it.each(serverFiles)("$file has no export lists or re-exports", ({ source }) => {
    expect(source.match(/^export\s+(?:type\s+)?[{*].*$/gm) ?? []).toEqual([]);
  });
});
