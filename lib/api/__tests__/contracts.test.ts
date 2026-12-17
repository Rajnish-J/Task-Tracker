import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { createTaskSchema } from "@/lib/schemas/tasks";
import { createTeamSchema } from "@/lib/schemas/teams";

// The app imports these files, so they must stay free of the database and Next.
describe("client-safe contracts", () => {
  it.each(["lib/schemas/tasks.ts", "lib/schemas/teams.ts", "lib/api/contracts/index.ts", "lib/api/contracts/envelope.ts"])(
    "%s imports no db or next/*",
    (file) => {
      const src = readFileSync(file, "utf8");
      expect(src).not.toMatch(/from "(@\/lib\/db|next\/|drizzle)/);
    },
  );

  it("validates with the shared schemas", () => {
    expect(createTeamSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(createTeamSchema.safeParse({ name: "Team" }).success).toBe(true);
    expect(createTaskSchema.safeParse({ projectId: "p", columnId: "c", title: "x", priority: "LOW" }).success).toBe(false);
  });
});
