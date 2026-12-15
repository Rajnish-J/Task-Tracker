"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { undoFinanceImport } from "@/app/finance-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IMPORT_FORMAT_LABELS, IMPORT_STATUS_LABELS, type ImportFormat, type ImportStatus } from "@/lib/finance/constants";

// Past imports and "Undo import" (spec 12 FT-IMPORT-08). Pattern:
// components/health/food-import-history.tsx.

export type ImportHistoryRow = {
  id: string;
  fileName: string;
  format: ImportFormat;
  // ISO timestamp; shown in the viewer's own time zone.
  createdAt: string;
  status: ImportStatus;
  insertedRows: number;
  adjustmentRows: number;
  checkpointRows: number;
  duplicateRows: number;
  errorRows: number;
  liveTransactions: number;
  editedTransactions: number;
  blockedBy: { id: string; fileName: string } | null;
};

// In the viewer's own time zone. The server renders it in its zone, so the
// element that shows it suppresses the hydration mismatch.
function formatLocalDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function ImportHistory({ rows }: { rows: readonly ImportHistoryRow[] }) {
  const [undoing, setUndoing] = React.useState<ImportHistoryRow | null>(null);
  if (rows.length === 0) return null;
  return (
    <section aria-labelledby="import-history" className="mx-auto w-full max-w-4xl space-y-3 p-4 md:p-6">
      <h2 id="import-history" className="font-semibold">
        Import history
      </h2>
      <ul className="divide-y rounded-lg border">
        {rows.map((row) => (
          <HistoryItem key={row.id} row={row} onUndo={() => setUndoing(row)} />
        ))}
      </ul>
      {undoing ? (
        <UndoImportDialog
          batch={undoing}
          onOpenChange={(open) => {
            if (!open) setUndoing(null);
          }}
        />
      ) : null}
    </section>
  );
}

function HistoryItem({ row, onUndo }: { row: ImportHistoryRow; onUndo: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 p-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{row.fileName}</p>
        <p className="text-xs text-muted-foreground">
          {IMPORT_FORMAT_LABELS[row.format]} ·{" "}
          <time dateTime={row.createdAt} suppressHydrationWarning>
            {formatLocalDate(row.createdAt)}
          </time>{" "}
          · {row.insertedRows} added · {row.adjustmentRows} adjustments ·{" "}
          {row.duplicateRows} duplicates · {row.errorRows} errors
        </p>
        {row.status === "completed" && row.blockedBy ? (
          <p className="text-xs text-muted-foreground">Undo {row.blockedBy.fileName} first.</p>
        ) : null}
      </div>
      <Badge variant={row.status === "completed" ? "secondary" : "outline"}>{IMPORT_STATUS_LABELS[row.status]}</Badge>
      {row.status === "completed" ? (
        <Button type="button" variant="outline" size="sm" disabled={row.blockedBy !== null} onClick={onUndo}>
          Undo import
        </Button>
      ) : null}
    </li>
  );
}

// "Delete 952 transactions imported on 13 Dec 2026?" Mounted while wanted.
export function UndoImportDialog({
  batch,
  onOpenChange,
  onDone,
}: {
  batch: Pick<ImportHistoryRow, "id" | "createdAt" | "liveTransactions" | "editedTransactions" | "fileName">;
  onOpenChange: (open: boolean) => void;
  onDone?: () => void;
}) {
  const router = useRouter();
  const date = formatLocalDate(batch.createdAt);
  const [pending, startTransition] = React.useTransition();
  const [error, setError] = React.useState<string | null>(null);

  function confirm() {
    startTransition(async () => {
      const result = await undoFinanceImport({ batchId: batch.id });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      toast.success(`Import undone: ${result.data.deleted} transactions deleted`);
      onOpenChange(false);
      onDone?.();
      router.refresh();
    });
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            Delete {batch.liveTransactions} transactions imported{date ? ` on ${date}` : ""}?
          </DialogTitle>
          <DialogDescription>
            Every transaction from {batch.fileName} goes, balance adjustments included, and any opening balance it set is
            restored. Your saved category mappings are kept.
            {batch.editedTransactions > 0
              ? ` ${batch.editedTransactions} of these were edited after import and will be deleted too.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? "Undoing…" : "Undo import"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
