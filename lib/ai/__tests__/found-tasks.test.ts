import { describe, expect, it } from "vitest";

import { foundTasks, taskPath } from "@/lib/ai/found-tasks";
import { resultLimit } from "@/lib/ai/limits";

const task = { id: "t1", title: "Pay rent", status: "To Do", priority: "HIGH" as const, projectId: "p1", project: "Home" };
const found = (result: string, state: "ok" | "error" = "ok", name = "find_tasks") => foundTasks({ name, state, result });

describe("task cards", () => {
  it("come from the search's own result", () => {
    expect(found(JSON.stringify({ total: 1, tasks: [task] }))).toEqual({ total: 1, tasks: [task] });
    expect(taskPath(task)).toBe("/projects/p1?task=t1");
  });

  it("are left out when there is nothing usable", () => {
    expect(found('{"total":0,"tasks":[]}')).toBeNull();
    expect(found('{"total":9,"tasks":[{"id"')).toBeNull();
    expect(found("Invalid input", "error")).toBeNull();
    expect(found('{"tasks":[{}]}', "ok", "get_task")).toBeNull();
  });

  it("get a whole result to read, unlike other actions", () => {
    expect(resultLimit("find_tasks")).toBeGreaterThan(5_600);
    expect(resultLimit("get_project_board")).toBe(2_000);
  });
});
