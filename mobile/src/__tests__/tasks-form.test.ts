import { toTaskBody } from "~/lib/tasks/task-form";

const form = { title: "  Ship it ", shortDescription: "", description: "", notes: "", referenceUrl: "", priority: "HIGH" as const, dueDate: "", columnId: "c1", tagId: "", newTag: "" };

test("empty optionals are left out", () => {
  expect(toTaskBody(form)).toEqual({ title: "Ship it", shortDescription: undefined, description: undefined, notes: undefined, referenceUrl: undefined, priority: "HIGH", columnId: "c1", dueDate: undefined });
});

test("a new tag name wins over a chosen tag", () => {
  expect(toTaskBody({ ...form, tagId: "t1", newTag: "urgent" })).toMatchObject({ tagName: "urgent" });
  expect(toTaskBody({ ...form, tagId: "t1" })).toMatchObject({ tagId: "t1" });
});

test("a due date is sent as YYYY-MM-DD", () => {
  expect(toTaskBody({ ...form, dueDate: "2026-12-20" }).dueDate).toBe("2026-12-20");
});

test("fields set on the web are sent back so an edit never clears them", () => {
  expect(toTaskBody({ ...form, shortDescription: "s", notes: "n", referenceUrl: "https://x.dev" })).toMatchObject({ shortDescription: "s", notes: "n", referenceUrl: "https://x.dev" });
});
