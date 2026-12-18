import { buildTree, mergeTargets, reorderIds, usageText, validateDefaultAccount, validateDeleteAll, validateEdit, validateMerge, validateNew } from "~/lib/finance/categories";
import type { CategoryNode } from "~/lib/finance/types";

const node = (id: string, over: Partial<CategoryNode> = {}): CategoryNode => ({
  id, kind: "expense", parentId: null, name: id, icon: null, color: null, sortOrder: 0, archived: false,
  usage: { transactions: 0, yearMinor: 0, budgets: 0, rules: 0, mappings: 0 }, ...over,
});
const nodes = [node("food"), node("snacks", { parentId: "food" }), node("rent"), node("salary", { kind: "income" }), node("old", { archived: true })];

describe("finance categories", () => {
  it("builds the tree per kind", () => {
    const t = buildTree(nodes, "expense");
    expect(t.map((n) => n.id)).toEqual(["food", "rent", "old"]);
    expect(t[0].children.map((c) => c.id)).toEqual(["snacks"]);
    expect(buildTree(nodes, "income").map((n) => n.id)).toEqual(["salary"]);
  });

  it("offers only merges the web allows", () => {
    expect(mergeTargets(nodes, nodes[0]).map((n) => n.id)).toEqual(["rent"]); // not itself, its sub, other kind or archived
    expect(mergeTargets(nodes, nodes[1]).map((n) => n.id)).toEqual(["food", "rent"]); // a sub goes into a category
    expect(validateMerge("food", "").intoId).toBeTruthy();
    expect(validateMerge("food", "rent")).toEqual({});
  });

  it("validates new and edited categories", () => {
    expect(validateNew({ name: "Fuel", icon: "⛽" }, "expense")).toEqual({});
    expect(validateNew({ name: " ", icon: "" }, "expense").name).toBeTruthy();
    expect(validateEdit("food", { name: "", icon: "" }).name).toBeTruthy();
  });

  it("reorders among siblings and stops at the ends", () => {
    expect(reorderIds(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
    expect(reorderIds(["a", "b", "c"], "a", -1)).toEqual(["a", "b", "c"]);
    expect(reorderIds(["a", "b", "c"], "c", 1)).toEqual(["a", "b", "c"]);
  });

  it("describes usage and checks settings input", () => {
    expect(usageText(node("x"))).toBe("Not used yet");
    expect(usageText(node("x", { usage: { transactions: 2, yearMinor: 0, budgets: 1, rules: 0, mappings: 0 } }))).toBe("2 transactions · 1 budget");
    expect(validateDefaultAccount("")).not.toEqual({});
    expect(validateDeleteAll("delete")).not.toEqual({});
    expect(validateDeleteAll("DELETE")).toEqual({});
  });
});
