"use client";

import * as React from "react";
import { FolderTree, Landmark, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { bulkUpdateTransactions } from "@/app/finance-actions";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { rowLabel } from "@/components/finance/transaction-row-parts";
import { useDeleteTransactions } from "@/components/finance/use-delete-transactions";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { bulkCategoryKind, MAX_BULK, needsDeleteConfirm } from "@/lib/finance/bulk-selection";
import { formatMoney } from "@/lib/finance/money";
import { categoryChips, subcategoryChips } from "@/lib/finance/transaction-form";
import type { TransactionRow } from "@/lib/finance/transaction-queries";

// The bar over the list while rows are selected (spec 5 FT-TXN-06):
// "N selected · ₹total" with Delete (a confirm above 10 rows), Change category
// and Change account. The server applies a change to all rows in one DB
// transaction with the same ownership and kind checks as a single edit.
export function TransactionsBulkBar({
  rows,
  onClear,
}: {
  rows: TransactionRow[];
  onClear: () => void;
}) {
  const { data } = useTransactionDialog();
  const { remove, pending: deleting } = useDeleteTransactions();
  const [confirming, setConfirming] = React.useState(false);
  const [changing, startChange] = React.useTransition();
  const [menu, setMenu] = React.useState<"category" | "account" | null>(null);

  const count = rows.length;
  const tooMany = count > MAX_BULK;
  const total = rows.reduce((sum, row) => sum + Math.abs(row.amountMinor), 0);
  const categoryKind = bulkCategoryKind(rows.map((row) => row.kind));
  const busy = deleting || changing;

  async function deleteSelected() {
    const gone = await remove(rows.map((row) => ({ id: row.id, label: rowLabel(row), amountMinor: row.amountMinor })));
    setConfirming(false);
    if (gone) onClear();
  }

  function change(patch: { categoryId?: string; subcategoryId?: string; accountId?: string }, done: string) {
    setMenu(null);
    startChange(async () => {
      const result = await bulkUpdateTransactions({ ids: rows.map((row) => row.id), ...patch });
      if (!result.ok) {
        toast.error(Object.values(result.fieldErrors)[0] ?? result.message);
        return;
      }
      toast.success(`${done} for ${result.data.updated} ${result.data.updated === 1 ? "transaction" : "transactions"}`);
      onClear();
    });
  }

  const topLevel = categoryKind ? categoryChips(data.categories, categoryKind, data.usage) : [];
  const openAccounts = data.accounts.filter((account) => !account.archived);

  return (
    <div
      role="region"
      aria-label="Selection"
      className="sticky top-0 z-30 flex flex-wrap items-center gap-2 rounded-lg border bg-popover px-3 py-2 text-sm shadow-sm"
    >
      <span className="font-medium">
        {count} selected · {formatMoney(total)}
      </span>
      {tooMany ? <span className="text-destructive">Select at most {MAX_BULK} at a time.</span> : null}

      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {confirming ? (
          <>
            <span>
              Delete {count} transactions?
            </span>
            <Button variant="destructive" size="sm" disabled={busy || tooMany} onClick={() => void deleteSelected()}>
              {deleting ? "Deleting…" : "Delete"}
            </Button>
            <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(false)}>
              Keep
            </Button>
          </>
        ) : (
          <>
            <Popover open={menu === "category"} onOpenChange={(open) => setMenu(open ? "category" : null)}>
              <PopoverTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || tooMany || !categoryKind}
                    title={categoryKind ? undefined : "Select only expenses, or only income, to change the category"}
                  >
                    <FolderTree />
                    Change category
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-64 p-1">
                <ScrollArea viewportClassName="max-h-72">
                  {topLevel.length === 0 ? (
                    <p className="p-2 text-sm text-muted-foreground">No categories to choose from.</p>
                  ) : (
                    topLevel.map((category) => (
                      <div key={category.id}>
                        <MenuButton onClick={() => change({ categoryId: category.id }, `Category set to ${category.name}`)}>
                          <span aria-hidden>{category.icon ?? "🏷️"}</span> {category.name}
                        </MenuButton>
                        {subcategoryChips(data.categories, category.id).map((sub) => (
                          <MenuButton
                            key={sub.id}
                            className="pl-8"
                            onClick={() =>
                              change(
                                { categoryId: category.id, subcategoryId: sub.id },
                                `Category set to ${category.name} › ${sub.name}`,
                              )
                            }
                          >
                            {sub.name}
                          </MenuButton>
                        ))}
                      </div>
                    ))
                  )}
                </ScrollArea>
              </PopoverContent>
            </Popover>

            <Popover open={menu === "account"} onOpenChange={(open) => setMenu(open ? "account" : null)}>
              <PopoverTrigger
                render={
                  <Button variant="outline" size="sm" disabled={busy || tooMany}>
                    <Landmark />
                    Change account
                  </Button>
                }
              />
              <PopoverContent align="end" className="w-56 p-1">
                <ScrollArea viewportClassName="max-h-72">
                  {openAccounts.map((account) => (
                    <MenuButton key={account.id} onClick={() => change({ accountId: account.id }, `Moved to ${account.name}`)}>
                      {account.name}
                    </MenuButton>
                  ))}
                </ScrollArea>
              </PopoverContent>
            </Popover>

            <Button
              variant="destructive"
              size="sm"
              disabled={busy || tooMany}
              onClick={() => (needsDeleteConfirm(count) ? setConfirming(true) : void deleteSelected())}
            >
              <Trash2 />
              Delete
            </Button>
          </>
        )}
        <Button variant="ghost" size="sm" disabled={busy} onClick={onClear}>
          <X />
          Clear
        </Button>
      </div>
    </div>
  );
}

function MenuButton({ className, ...props }: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent ${className ?? ""}`}
      {...props}
    />
  );
}
