import { describe, expect, it } from "vitest";

import { finishedBefore, repeatGuard, retryNote } from "@/lib/ai/done-actions";

const ask = (text: string, cutShort = true) => ({ role: "user", content: [{ type: "text", text }], text, cutShort });
const calls = (...list: [id: string, name: string, input: object][]) => ({
  role: "assistant",
  content: list.map(([toolCallId, toolName, input]) => ({ type: "tool-call", toolCallId, toolName, input })),
  text: null,
  cutShort: true,
});
const results = (...list: [id: string, value: string, ok?: boolean, approval?: string][]) => ({
  role: "tool",
  content: list.map(([toolCallId, value, ok = true, approval]) => ({
    type: "tool-result",
    toolCallId,
    output: { type: "text", value },
    _ok: ok,
    ...(approval ? { _approval: approval } : {}),
  })),
  text: null,
  cutShort: true,
});
const newestFirst = (...rows: Parameters<typeof finishedBefore>[0][number][]) => rows.reverse();

describe("what a retry must not repeat", () => {
  it("is every change that worked, in order, and nothing else", () => {
    const rows = newestFirst(
      ask("make two"),
      calls(["1", "save_project", { name: "A" }], ["2", "list_workspace", {}]),
      results(["1", '{"projectId":"p1"}'], ["2", "{}"]),
      calls(["3", "save_task", { title: "B" }], ["4", "delete_project", { projectId: "p0" }], ["5", "save_task", { title: "C" }]),
      results(["3", "No such column", false], ["4", "Not deleted yet", true, "a1"], ["5", '{"taskId":"t5"}']),
    );
    expect(finishedBefore(rows, "make two").map((d) => d.result)).toEqual(['{"projectId":"p1"}', '{"taskId":"t5"}']);
  });

  it("covers earlier attempts at the same message, and no other message", () => {
    const attempt = (id: string) => [ask("go"), calls([id, "save_project", { name: id }]), results([id, id])];
    const rows = newestFirst(ask("other"), calls(["0", "save_project", { name: "0" }]), results(["0", "0"]), ...attempt("1"), ...attempt("2"));
    expect(finishedBefore(rows, "go").map((d) => d.result)).toEqual(["1", "2"]);
    expect(finishedBefore(newestFirst(ask("go", false)), "go")).toEqual([]);
  });

  it("does not count an answer that was only repeated", () => {
    const attempt = (id: string) => [ask("two of A"), calls([id, "save_project", { name: "A" }]), results([id, "first"])];
    expect(finishedBefore(newestFirst(...attempt("1"), ...attempt("2")), "two of A")).toHaveLength(1);
    const both = [ask("two of A"), calls(["3", "save_project", { name: "A" }], ["4", "save_project", { name: "A" }]), results(["3", "first"], ["4", "second"])];
    expect(finishedBefore(newestFirst(...attempt("1"), ...both), "two of A").map((d) => d.result)).toEqual(["first", "second"]);
  });

  it("counts a checklist that was only partly added", () => {
    const rows = newestFirst(ask("go"), calls(["1", "add_checklist_items", {}]), results(["1", "Created 6 of 7 checklist items.", false]));
    expect(finishedBefore(rows, "go")).toHaveLength(1);
  });

  it("is answered once each, whatever the order of the fields", () => {
    const args = { projectId: "p", title: "A", notes: null };
    const guard = repeatGuard([{ name: "save_task", args, result: "first" }]);
    expect(guard("save_task", { title: "B", projectId: "p" })).toBeNull();
    expect(guard("save_task", { title: "A", projectId: "p" })).toBe("first");
    expect(guard("save_task", { title: "A", projectId: "p" })).toBeNull();
  });

  it("is told to the model", () => {
    expect(retryNote([])).toBe("");
    expect(retryNote([{ name: "save_project", args: { name: "A" }, result: '{"projectId":"p1"}' }])).toContain(
      '- Created project: A {"projectId":"p1"}',
    );
  });
});
