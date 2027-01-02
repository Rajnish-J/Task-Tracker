import { describe, expect, it, vi } from "vitest";

import { needsApproval, typedAnswer } from "@/lib/ai/approvals";
import { applyApproval, approvalOutcome, countChanges, isOpen } from "@/lib/ai/client/messages";
import type { ApprovalView, ChatMessageView } from "@/lib/ai/chat-types";

vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/auth", () => ({ auth: {} }));

describe("what waits for approval", () => {
  it("is every project, section and column, and a second task", () => {
    expect(["delete_project", "delete_section", "delete_column"].every((t) => needsApproval(t, 0))).toBe(true);
    expect(needsApproval("delete_task", 0)).toBe(false);
    expect(needsApproval("delete_task", 1)).toBe(true);
    expect(needsApproval("delete_checklist_item", 3)).toBe(false);
    expect(needsApproval("save_task", 1)).toBe(false);
  });
});

describe("a typed answer", () => {
  it.each(["yes", "Yes.", " yes please! ", "delete it", "OK"])("%s approves", (text) => {
    expect(typedAnswer(text)).toBe("approve");
  });
  it.each(["no", "No thanks.", "cancel", "leave it"])("%s cancels", (text) => {
    expect(typedAnswer(text)).toBe("cancel");
  });
  it("does not take “delete it” for an answer to a change that is not a delete", () => {
    expect(typedAnswer("delete it", [{ action: "Add" }])).toBeNull();
    expect(typedAnswer("delete it", [{}])).toBe("approve");
    expect(typedAnswer("yes", [{ action: "Add" }])).toBe("approve");
  });
  it.each(["yes, and rename the other one", "why?", "delete the Mobile App project", ""])(
    "%s goes to the assistant",
    (text) => {
      expect(typedAnswer(text)).toBeNull();
    },
  );
});

describe("a held delete on screen", () => {
  const approval: ApprovalView = { id: "a", title: "Delete", detail: "", status: "pending", expiresAt: "" };
  const reply = {
    id: "r",
    role: "assistant",
    text: "",
    toolCalls: [{ id: "c", name: "delete_project", state: "ok", approval }],
  } as unknown as ChatMessageView;

  it("is no change until approved", () => {
    expect(countChanges(reply)).toBe(0);
    const [after] = applyApproval([reply], { ...approval, status: "approved" });
    expect(countChanges(after)).toBe(1);
  });
});

describe("a held change that is not a delete", () => {
  const approval: ApprovalView = { id: "a", title: "Add expense", detail: "", action: "Add", status: "pending", expiresAt: "" };

  it("is never described as deleted", () => {
    const say = (status: ApprovalView["status"]) => approvalOutcome({ ...approval, status });
    expect(say("approved")).toBe("Added");
    for (const status of ["cancelled", "failed", "expired"] as const) expect(say(status)).not.toMatch(/delete/i);
  });
});

describe("an approval that has run out of time", () => {
  const approval: ApprovalView = {
    id: "a",
    title: "Delete",
    detail: "",
    status: "pending",
    expiresAt: "2027-01-01T00:10:00.000Z",
  };

  it("has no buttons, and says so", () => {
    expect(isOpen(approval, Date.parse("2027-01-01T00:09:59.000Z"))).toBe(true);
    expect(isOpen(approval, Date.parse("2027-01-01T00:10:00.000Z"))).toBe(false);
    expect(approvalOutcome({ ...approval, status: "expired" })).toContain("Expired");
  });
});
