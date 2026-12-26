import { describe, expect, it } from "vitest";

import { actionState, describeAction } from "@/lib/ai/action-text";

type Call = Parameters<typeof describeAction>[0];

const call = (name: string, args: object = {}, result: object | string | null = {}, state: Call["state"] = "ok") =>
  ({ name, args, state, result: typeof result === "string" || !result ? result : JSON.stringify(result) }) as Call;

const task = { projectId: "p1", taskId: "t1" };

describe("actions in plain words", () => {
  it("names what was made and links to it", () => {
    expect(
      describeAction(call("save_task", { projectId: "p1", columnId: "c1", title: "Login screen" }, { ok: true, taskId: "t1" })),
    ).toEqual({ text: "Created task: Login screen", path: "/projects/p1?task=t1" });
    expect(describeAction(call("save_project", { name: "Site" }, { projectId: "p9" }))).toEqual({
      text: "Created project: Site",
      path: "/projects/p9",
    });
  });

  it("tells an edit from a move", () => {
    expect(describeAction(call("save_task", { ...task, priority: "HIGH" }, { title: "Login" })).text).toBe("Updated task: Login");
    expect(
      describeAction(call("save_task", { ...task, columnId: "c2", title: null }, { title: "Login", status: "Done" })).text,
    ).toBe("Moved task: Login → Done");
  });

  it("says when something is running or failed, and links nowhere", () => {
    const args = { projectId: "p1", title: "Login" };
    expect(describeAction(call("save_task", args, null, "running"))).toEqual({ text: "Creating task: Login", path: undefined });
    expect(describeAction(call("save_task", args, "Column c9 not found", "error"))).toEqual({
      text: "Could not create task: Login",
      path: undefined,
    });
  });

  it("reads actions saved under their former names", () => {
    expect(describeAction(call("create_task", { projectId: "p1", title: "A" }, { taskId: "t1" })).text).toBe("Created task: A");
    expect(describeAction(call("update_project", { projectId: "p1", name: "B" })).text).toBe("Updated project: B");
    expect(describeAction(call("move_task", { ...task, toColumnId: "c1" })).text).toBe("Moved task");
    expect(describeAction(call("create_story_tasks", { ...task, items: [{}, {}] })).text).toBe("Added 2 checklist items");
  });

  it("reads a name out of a result that was cut short", () => {
    expect(describeAction(call("get_project_board", { projectId: "p1" }, '{"id":"p1","name":"My \\"big\\" board","col'))).toEqual({
      text: 'Looked at board: My "big" board',
      path: "/projects/p1",
    });
    expect(describeAction(call("find_tasks", {}, '{"total":3,"tasks":[{"id"')).text).toBe("Found 3 tasks");
  });

  it("never shows a tool name or an id", () => {
    const names = ["list_workspace", "find_tasks", "get_project_board", "get_task", "save_section", "delete_section", "save_project",
      "delete_project", "save_column", "delete_column", "save_task", "delete_task", "add_checklist_items", "update_checklist_items",
      "delete_checklist_item", "something_new"];
    const ids = { projectId: "id-1", taskId: "id-2", sectionId: "id-3", columnId: "id-4", itemId: "id-5" };
    for (const name of names) {
      for (const state of ["ok", "running", "error"] as const) {
        const { text } = describeAction(call(name, ids, state === "error" ? "Task id-2 not found" : { ok: true }, state));
        expect(text).not.toMatch(/id-\d|_|undefined/);
      }
    }
  });

  it("puts every state into words", () => {
    const approval = { id: "a", title: "Delete project “X”", detail: "", status: "pending" as const, expiresAt: "" };
    expect(actionState(call("save_task", {}, null, "running"))).toBe("Running");
    expect(actionState(call("save_task", {}, "", "error"))).toBe("Failed");
    expect(actionState({ ...call("delete_project"), approval })).toBe("Waiting for you");
    expect(describeAction({ ...call("delete_project"), approval }).text).toBe("Delete project “X”");
  });
});
