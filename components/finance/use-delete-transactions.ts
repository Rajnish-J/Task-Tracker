"use client";

import * as React from "react";
import { toast } from "sonner";

import { deleteTransactions, undoDeleteTransactions } from "@/app/finance-actions";
import { formatMoney } from "@/lib/finance/money";

export const UNDO_TOAST_SECONDS = 5;

export type DeletableRow = { id: string; label: string; amountMinor: number };

// "Deleted ₹180 Snacks", or "Deleted 12 transactions · ₹4,200".
export function deletedToast(rows: readonly DeletableRow[], totalMinor: number): string {
  if (rows.length === 1) return `Deleted ${formatMoney(Math.abs(rows[0].amountMinor))} ${rows[0].label}`;
  return `Deleted ${rows.length} transactions · ${formatMoney(totalMinor)}`;
}

// What undo tells the person when it could only put some rows back.
export function restoredToast(restored: number, skipped: number): string {
  if (skipped === 0) return restored === 1 ? "Transaction restored" : `${restored} transactions restored`;
  if (restored === 0) return "Couldn't restore: their account or category was deleted.";
  return `Restored ${restored}. ${skipped} couldn't be restored because their account or category was deleted.`;
}

// Deletes transactions and offers a five-second Undo (spec 5 FT-TXN-06): the
// server seals the deleted rows into a two-minute signed token and undo sends
// it back. Returns true once the rows are gone.
export function useDeleteTransactions() {
  const [pending, startTransition] = React.useTransition();

  const remove = React.useCallback(
    (rows: readonly DeletableRow[]): Promise<boolean> =>
      new Promise((resolve) => {
        startTransition(async () => {
          let result;
          try {
            result = await deleteTransactions({ ids: rows.map((row) => row.id) });
          } catch {
            toast.error("Couldn't delete. Check your connection and try again.");
            resolve(false);
            return;
          }
          if (!result.ok) {
            toast.error(result.message);
            resolve(false);
            return;
          }
          const { undoToken, totalMinor } = result.data;
          toast.success(deletedToast(rows, totalMinor), {
            duration: UNDO_TOAST_SECONDS * 1000,
            action: {
              label: "Undo",
              onClick: async () => {
                try {
                  const restored = await undoDeleteTransactions({ token: undoToken });
                  if (!restored.ok) {
                    toast.error(restored.message);
                    return;
                  }
                  const { restored: count, skipped } = restored.data;
                  if (skipped > 0) toast.warning(restoredToast(count, skipped));
                  else toast.success(restoredToast(count, skipped));
                } catch {
                  toast.error("Couldn't restore. Check your connection and try again.");
                }
              },
            },
          });
          resolve(true);
        });
      }),
    [],
  );

  return { remove, pending };
}
