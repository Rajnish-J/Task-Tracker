import { describe, expect, it } from "vitest";

import { undoBlockedBy, type BatchSummary } from "@/lib/finance/import/undo-rules";

const batch = (id: string, day: number, patch: Partial<BatchSummary> = {}): BatchSummary => ({
  id,
  createdAt: new Date(Date.UTC(2026, 11, day)),
  status: "completed",
  dependentRows: 0,
  ...patch,
});

describe("undoBlockedBy", () => {
  it("lets the latest import be undone", () => {
    expect(undoBlockedBy([batch("a", 1), batch("b", 2, { dependentRows: 3 })], "b")).toBeNull();
  });

  it("blocks an import that a later one's adjustments or openings were built on", () => {
    const batches = [batch("a", 1), batch("b", 2, { dependentRows: 2 })];
    expect(undoBlockedBy(batches, "a")?.id).toBe("b");
  });

  it("ignores a later import that depends on nothing (a re-import, or only matches)", () => {
    expect(undoBlockedBy([batch("a", 1), batch("b", 2)], "a")).toBeNull();
  });

  it("ignores an undone later import and earlier imports", () => {
    expect(undoBlockedBy([batch("a", 2), batch("b", 3, { status: "undone", dependentRows: 1 }), batch("c", 1, { dependentRows: 1 })], "a")).toBeNull();
  });

  it("returns null for an unknown batch", () => {
    expect(undoBlockedBy([batch("a", 1)], "zzz")).toBeNull();
  });
});
