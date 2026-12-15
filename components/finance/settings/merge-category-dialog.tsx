"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";

import { mergeCategories, previewMergeCategories } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CategoryNode } from "@/lib/finance/category-queries";
import { mergeRefusal } from "@/lib/finance/category-merge";
import type { MergePreview } from "@/lib/finance/category-mutations";
import { formatMoney } from "@/lib/finance/money";

function plural(count: number, one: string, many = `${one}s`) {
  return `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;
}

function monthLabel(month: string | null) {
  return month === null ? "the default budget" : month.slice(0, 7);
}

// "Merge Fitness into…" (spec 11 FT-SET-04): pick the target, read every count,
// confirm. There is no undo, so the counts are the safety net.
export function MergeCategoryDialog({
  from,
  nodes,
  onOpenChange,
}: {
  from: CategoryNode;
  nodes: CategoryNode[];
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(true);
  const [intoId, setIntoId] = React.useState("");
  const [preview, setPreview] = React.useState<MergePreview | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [confirmBudgets, setConfirmBudgets] = React.useState(false);
  const [loading, startLoad] = React.useTransition();
  const [merging, startMerge] = React.useTransition();

  const byId = React.useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes]);
  const options = React.useMemo(
    () =>
      nodes
        .filter((node) => node.kind === from.kind && !node.archived && mergeRefusal(from, node) === null)
        .map((node) => ({
          value: node.id,
          label: node.parentId ? `${byId.get(node.parentId)?.name ?? ""} › ${node.name}` : node.name,
        })),
    [nodes, from, byId],
  );

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function choose(next: string | null) {
    if (!next) return;
    setIntoId(next);
    setPreview(null);
    setError(null);
    setConfirmBudgets(false);
    startLoad(async () => {
      const result = await previewMergeCategories({ fromId: from.id, intoId: next });
      if (!result.ok) {
        setError(result.fieldErrors.intoId ?? result.message);
        return;
      }
      setPreview(result.data);
    });
  }

  const conflicts = preview?.budgetConflicts ?? [];
  const needsBudgetConfirm = conflicts.length > 0;

  function confirm() {
    startMerge(async () => {
      const result = await mergeCategories({ fromId: from.id, intoId, confirmBudgets });
      if (!result.ok) {
        setError(result.fieldErrors.confirmBudgets ?? result.fieldErrors.intoId ?? result.message);
        return;
      }
      toast.success(`${from.name} merged into ${result.data.intoName}`);
      handleOpenChange(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Merge {from.name} into…</DialogTitle>
          <DialogDescription>
            Everything that uses {from.name} moves to the category you choose, then {from.name} is deleted. Your income,
            spending and balances don&apos;t change. This can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <span id="merge-into-label" className="text-sm font-medium">
            Merge into
          </span>
          <Select items={options} value={intoId} onValueChange={choose}>
            <SelectTrigger aria-labelledby="merge-into-label" className="h-9 w-full">
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {loading ? <p className="text-sm text-muted-foreground">Counting…</p> : null}
        {preview ? (
          <div role="status" className="space-y-1 rounded-lg border bg-muted/40 px-3 py-2.5 text-sm">
            <p className="font-medium">
              {preview.fromName} → {preview.intoName}
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
              <li>{plural(preview.transactions, "transaction")} move{preview.transactions === 1 ? "s" : ""}</li>
              <li>{plural(preview.recurringRules, "recurring item")}</li>
              <li>{plural(preview.mappings, "saved import mapping")}</li>
              {preview.fromIsSub ? null : (
                <>
                  <li>
                    {plural(preview.subcategoriesMoved, "subcategory", "subcategories")} move under {preview.intoName}
                    {preview.subcategoriesMerged > 0
                      ? `, ${plural(preview.subcategoriesMerged, "same-named one")} merge`
                      : ""}
                  </li>
                  <li>{plural(preview.budgetsMoved, "budget")} move over</li>
                </>
              )}
              {preview.fromIsSub ? <li>Rows lose the {preview.fromName} subcategory</li> : null}
            </ul>
            {needsBudgetConfirm ? (
              <div className="mt-2 space-y-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-2">
                <p className="text-xs font-medium">Both have a budget, so they&apos;ll be added together:</p>
                <ul className="space-y-0.5 text-xs">
                  {conflicts.map((entry) => (
                    <li key={entry.month ?? "default"} className="tabular-nums">
                      {monthLabel(entry.month)}: {formatMoney(entry.fromMinor)} + {formatMoney(entry.intoMinor)} ={" "}
                      <span className="font-medium">{formatMoney(entry.totalMinor)}</span>
                    </li>
                  ))}
                </ul>
                <label className="flex cursor-pointer items-center gap-2 text-xs">
                  <Checkbox checked={confirmBudgets} onCheckedChange={(next) => setConfirmBudgets(next === true)} />
                  Add these budgets together
                </label>
              </div>
            ) : null}
          </div>
        ) : null}
        {error ? <p className="text-sm text-destructive">{error}</p> : null}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button
            type="button"
            variant="destructive"
            disabled={!preview || merging || (needsBudgetConfirm && !confirmBudgets)}
            onClick={confirm}
          >
            {merging ? "Merging…" : "Merge"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
