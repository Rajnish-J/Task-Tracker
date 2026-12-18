import { flattenTree, keepFields, parentOptions } from "~/lib/tasks/tree";
import type { SectionNode, SectionProject, SectionsTree } from "~/lib/tasks/types";

const proj = (id: string): SectionProject => ({ id, name: id, slug: id, taskCount: 0, description: null, dueDate: null, sectionId: null, tag: null });
const node = (id: string, children: SectionNode[] = [], projects: SectionProject[] = []): SectionNode => ({
  id, name: id, slug: id, parentId: null, position: 0, description: null, tag: null, projects, children, taskCount: 0,
});
const data: SectionsTree = { tree: [node("a", [node("b", [], [proj("p2")])], [proj("p1")])], ungroupedProjects: [proj("p3")] };

test("flattens depth-first with projects under their section", () => {
  expect(flattenTree(data, new Set()).map((r) => `${r.depth}${r.key}`)).toEqual(["0s:a", "1s:b", "2p:p2", "1p:p1", "0p:p3"]);
});

test("a collapsed section hides its contents", () => {
  expect(flattenTree(data, new Set(["a"])).map((r) => r.key)).toEqual(["s:a", "p:p3"]);
});

test("parent options exclude the section and its subtree", () => {
  expect(parentOptions(data).map((o) => o.value)).toEqual(["a", "b"]);
  expect(parentOptions(data, "a")).toEqual([]);
  expect(parentOptions(data, "b").map((o) => o.value)).toEqual(["a"]);
});

test("an edit sends back the tag and due date it doesn't show", () => {
  const tag = { id: "t1", name: "x", color: "c" };
  expect(keepFields({ type: "project", project: { ...proj("p"), tag, dueDate: "2026-12-20T00:00:00.000Z" } })).toEqual({ tagId: "t1", dueDate: "2026-12-20" });
  expect(keepFields({ type: "section", node: { ...node("a"), tag } })).toEqual({ tagId: "t1" });
  expect(keepFields({ type: "project", project: proj("p") })).toEqual({});
});
