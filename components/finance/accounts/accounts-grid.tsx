"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { rectSortingStrategy, SortableContext, sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { ArrowLeftRight, Plus } from "lucide-react";
import { toast } from "sonner";

import { reorderAccounts } from "@/app/finance-actions";
import { UnarchiveButton } from "@/components/finance/accounts/unarchive-button";
import { AccountCard, type AccountCardActions } from "@/components/finance/accounts/account-card";
import { AccountDialog } from "@/components/finance/accounts/account-dialog";
import { ArchiveAccountDialog, DeleteAccountDialog } from "@/components/finance/accounts/account-lifecycle-dialogs";
import { TransferDialog } from "@/components/finance/accounts/transfer-dialog";
import { ReconcileBalanceDialog } from "@/components/finance/reconcile-balance-dialog";
import { Button } from "@/components/ui/button";
import { moveInOrder, type AccountCardData } from "@/lib/finance/accounts";
import { formatMoney } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

type Dialog =
  | { type: "edit"; account: AccountCardData | null }
  | { type: "reconcile"; account: AccountCardData }
  | { type: "transfer"; account: AccountCardData | null }
  | { type: "archive"; account: AccountCardData }
  | { type: "delete"; account: AccountCardData };

// The accounts grid (spec 7 FT-ACCT-01): cards in the user's order, a total
// row, "+ Add account" and drag to reorder (pointer or keyboard).
export function AccountsGrid({
  accounts,
  archived,
  total,
  totalNetChange,
  today,
}: {
  accounts: AccountCardData[];
  archived: AccountCardData[];
  total: number;
  totalNetChange: number;
  today: string;
}) {
  const router = useRouter();
  const [items, setItems] = React.useState(accounts);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);
  const [dialogKey, setDialogKey] = React.useState(0);

  // Take the server's list back after a save or refresh.
  const [seen, setSeen] = React.useState(accounts);
  if (seen !== accounts) {
    setSeen(accounts);
    setItems(accounts);
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const open = React.useCallback((next: Dialog) => {
    setDialogKey((key) => key + 1);
    setDialog(next);
  }, []);

  const actions = React.useMemo<AccountCardActions>(
    () => ({
      onEdit: (account) => open({ type: "edit", account }),
      onReconcile: (account) => open({ type: "reconcile", account }),
      onTransfer: (account) => open({ type: "transfer", account }),
      onArchive: (account) => open({ type: "archive", account }),
      onDelete: (account) => open({ type: "delete", account }),
    }),
    [open],
  );

  async function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const previous = items;
    const orderedIds = moveInOrder(
      items.map((item) => item.id),
      String(active.id),
      String(over.id),
    );
    setItems(orderedIds.map((id) => previous.find((item) => item.id === id)!));
    const result = await reorderAccounts({ orderedIds });
    if (!result.ok) {
      setItems(previous);
      toast.error(result.message);
      return;
    }
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card/80 px-4 py-3 backdrop-blur">
        <div>
          <p className="text-sm text-muted-foreground">Total across accounts</p>
          <p className={cn("text-2xl font-semibold tabular-nums", total < 0 && "text-destructive")}>
            {formatMoney(total)}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">
            {totalNetChange === 0 ? "No change this month" : `${formatMoney(totalNetChange, { sign: true })} this month`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {items.length >= 2 ? (
            <Button variant="outline" onClick={() => open({ type: "transfer", account: null })}>
              <ArrowLeftRight />
              Transfer
            </Button>
          ) : null}
          <Button onClick={() => open({ type: "edit", account: null })}>
            <Plus />
            Add account
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-14 text-center">
          <p className="font-medium">No accounts yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Add Bank, Cash or a card. Each account keeps its own balance and carry-forward.
          </p>
        </div>
      ) : (
        <DndContext id="finance-accounts-dnd" sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={items.map((item) => item.id)} strategy={rectSortingStrategy}>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((account) => (
                <AccountCard key={account.id} account={account} actions={actions} />
              ))}
            </ul>
          </SortableContext>
        </DndContext>
      )}

      {archived.length > 0 ? (
        <section aria-labelledby="archived-accounts" className="flex flex-col gap-2">
          <h2 id="archived-accounts" className="text-sm font-semibold">
            Archived
          </h2>
          <ul className="flex flex-col overflow-hidden rounded-xl border">
            {archived.map((account) => (
              <li key={account.id} className="flex items-center gap-3 border-b px-3 py-2.5 last:border-b-0">
                <Link href={`/finance/accounts/${account.id}`} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
                  {account.name}
                </Link>
                <span className="text-sm tabular-nums text-muted-foreground">{formatMoney(account.balance)}</span>
                <UnarchiveButton account={account} />
                <Button variant="ghost" size="sm" onClick={() => open({ type: "delete", account })}>
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {dialog?.type === "archive" ? (
        <ArchiveAccountDialog
          key={dialogKey}
          account={dialog.account}
          onOpenChange={(isOpen) => {
            if (!isOpen) setDialog(null);
          }}
        />
      ) : null}
      {dialog?.type === "delete" ? (
        <DeleteAccountDialog
          key={dialogKey}
          account={dialog.account}
          others={items.filter((item) => item.id !== dialog.account.id).map(({ id, name }) => ({ id, name }))}
          onOpenChange={(isOpen) => {
            if (!isOpen) setDialog(null);
          }}
        />
      ) : null}
      {dialog?.type === "edit" ? (
        <AccountDialog
          key={dialogKey}
          account={dialog.account}
          onOpenChange={(isOpen) => {
            if (!isOpen) setDialog(null);
          }}
        />
      ) : null}
      {dialog?.type === "transfer" ? (
        <TransferDialog
          key={dialogKey}
          accounts={items.map(({ id, name, balance }) => ({ id, name, balance }))}
          fromId={dialog.account?.id}
          today={today}
          onOpenChange={(isOpen) => {
            if (!isOpen) setDialog(null);
          }}
        />
      ) : null}
      {dialog?.type === "reconcile" ? (
        <ReconcileBalanceDialog
          key={dialogKey}
          accountId={dialog.account.id}
          accountName={dialog.account.name}
          today={today}
          trigger={null}
          defaultOpen
          onOpenChange={(isOpen) => {
            if (!isOpen) setDialog(null);
          }}
        />
      ) : null}
    </div>
  );
}
