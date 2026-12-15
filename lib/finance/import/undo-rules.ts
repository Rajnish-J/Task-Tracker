// When an import can be undone (spec 12 FT-IMPORT-08). Pure.
//
// Undo deletes the batch's transactions and restores the opening balances it
// set. A later import's balance adjustments (and the opening balances it set,
// because there was no earlier history) were computed on top of this batch's
// rows, so undoing this one first would leave them wrong: the later batch must
// be undone first. A later import that only matched, or inserted nothing,
// depends on nothing and doesn't block.

export type BatchSummary = {
  id: string;
  createdAt: Date;
  status: "completed" | "failed" | "undone";
  // Adjustments it posted plus opening balances it set: what depends on the
  // rows that were there before it.
  dependentRows: number;
};

// The later completed batch that blocks undoing `batchId`, or null.
export function undoBlockedBy(batches: readonly BatchSummary[], batchId: string): BatchSummary | null {
  const target = batches.find((b) => b.id === batchId);
  if (!target) return null;
  const later = batches
    .filter((b) => b.id !== batchId && b.status === "completed" && b.dependentRows > 0 && b.createdAt.getTime() >= target.createdAt.getTime())
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  return later[0] ?? null;
}
