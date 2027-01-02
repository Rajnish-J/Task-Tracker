import { describe, expect, it, vi } from "vitest";

import { executeTool } from "@/lib/ai/tools";

const task = (id: string, title: string, due: string | null) => ({
  id,
  title,
  priority: "MEDIUM",
  dueDate: due ? new Date(`${due}T00:00:00.000Z`) : null,
});

vi.mock("@/lib/auth", () => ({ auth: {} }));
vi.mock("@/lib/db", () => ({
  db: {
    query: {
      projects: {
        findMany: vi.fn(async () =>
          ["Web", "Mobile"].map((name) => ({
            id: name,
            name,
            columns: [
              { id: `${name}-todo`, name: "To Do", tasks: [task(`${name}-1`, "Fix login", "2027-03-02")] },
              { id: `${name}-done`, name: "Done", tasks: [task(`${name}-2`, "Old work", "2027-01-01")] },
            ],
          })),
        ),
      },
    },
  },
}));
vi.mock("@/lib/security/task-tree", () => ({ openTaskTree: vi.fn() }));

const find = async (input: object, today = "2027-04-01") =>
  JSON.parse((await executeTool("find_tasks", input, "u", today)).content) as {
    total: number;
    tasks: { id: string; project: string; columnId: string; status: string }[];
  };

describe("find_tasks", () => {
  it("returns a name from every board it is on, with where each one is", async () => {
    const { total, tasks } = await find({ text: "login fix" });
    expect(total).toBe(2);
    expect(tasks.map((t) => [t.project, t.columnId])).toEqual([
      ["Web", "Web-todo"],
      ["Mobile", "Mobile-todo"],
    ]);
  });

  it("filters by status, and never calls a done task overdue", async () => {
    expect((await find({ status: "done" })).total).toBe(2);
    expect((await find({ overdue: true })).tasks.map((t) => t.status)).toEqual(["To Do", "To Do"]);
  });

  it("sorts by due date", async () => {
    expect((await find({})).tasks.map((t) => t.id)).toEqual(["Web-2", "Mobile-2", "Web-1", "Mobile-1"]);
  });

  it("refuses an impossible date", async () => {
    const result = await executeTool("find_tasks", { dueFrom: "2027-02-31" }, "u");
    expect(result).toMatchObject({ isError: true, content: expect.stringContaining("not a real date") });
  });
});
