import { beforeEach, describe, expect, it, vi } from "vitest";

import { executeTool } from "@/lib/ai/tools";
import { updateTaskCore } from "@/lib/db/mutations";

vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/db", () => ({
  db: {
    query: {
      projects: { findFirst: vi.fn(async () => ({ id: "p" })) },
      tasks: {
        findFirst: vi.fn(async () => ({
          title: "Login",
          shortDescription: "One line",
          description: "Details",
          notes: "Notes",
          referenceUrl: "https://example.com",
          priority: "LOW",
          dueDate: new Date("2027-03-01T00:00:00.000Z"),
          columnId: "col",
          tagId: null,
        })),
      },
    },
  },
}));
vi.mock("@/lib/db/mutations", () => ({
  updateTaskCore: vi.fn(),
  personalSpace: (userId: string) => ({ userId }),
  MutationError: class extends Error {},
}));
vi.mock("@/lib/security/task-tree", () => ({ openTaskTree: vi.fn() }));

const stored = {
  title: "Login",
  shortDescription: "One line",
  description: "Details",
  notes: "Notes",
  referenceUrl: "https://example.com",
  priority: "LOW",
  dueDate: "2027-03-01",
};
const update = (input: object) => executeTool("save_task", { projectId: "p", taskId: "t", ...input }, "u");
const saved = () => vi.mocked(updateTaskCore).mock.calls[0][0];

beforeEach(() => {
  vi.mocked(updateTaskCore).mockReset();
});

describe("update_task", () => {
  it("changes only the priority when every other field is null", async () => {
    await update({
      priority: "HIGH",
      title: null,
      shortDescription: null,
      description: null,
      notes: null,
      referenceUrl: null,
      dueDate: null,
      clear: null,
    });
    expect(saved()).toMatchObject({ ...stored, priority: "HIGH" });
  });

  it("removes only the fields listed in clear", async () => {
    await update({ clear: ["dueDate", "notes"] });
    expect(saved()).toMatchObject({ ...stored, dueDate: undefined, notes: undefined });
  });
});
