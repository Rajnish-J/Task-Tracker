"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { archiveAccount, deleteAccount, moveAccountTransactions } from "@/app/finance-actions";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

type Target = { id: string; name: string };

// "Archive Cash?" (spec 7 FT-ACCT-05). Mounted while wanted; closes through
// onOpenChange(false).
export function ArchiveAccountDialog({
  account,
  onOpenChange,
}: {
  account: Target;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const [pending, startTransition] = React.useTransition();

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function confirm() {
    startTransition(async () => {
      const result = await archiveAccount({ id: account.id });
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(`${account.name} archived`);
      handleOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Archive {account.name}?</DialogTitle>
          <DialogDescription>
            It leaves the pickers and the Overview (unless it still holds money). Its history stays and still counts in
            every month and total, so no figure changes. You can unarchive it any time.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button onClick={confirm} disabled={pending}>
            {pending ? "Archiving…" : "Archive"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// "Delete Cash?" Only an account nothing refers to can go. When it has
// history the refusal is shown with a way out: archive it, or move its
// transactions to another account and then delete.
export function DeleteAccountDialog({
  account,
  others,
  redirectTo,
  onOpenChange,
}: {
  account: Target;
  // Active accounts the transactions can move to.
  others: Target[];
  // Where to go after deleting (the detail page's own URL no longer exists).
  redirectTo?: string;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(true);
  const [blocked, setBlocked] = React.useState<string | null>(null);
  const [moveError, setMoveError] = React.useState<string | null>(null);
  const [target, setTarget] = React.useState("");
  const [pending, startTransition] = React.useTransition();
  const items = others.map((other) => ({ value: other.id, label: other.name }));

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function remove() {
    startTransition(async () => {
      const result = await deleteAccount({ id: account.id });
      if (!result.ok) {
        setBlocked(result.message);
        return;
      }
      toast.success(`${account.name} deleted`);
      handleOpenChange(false);
      if (redirectTo) router.push(redirectTo);
    });
  }

  function move() {
    startTransition(async () => {
      const result = await moveAccountTransactions({ fromId: account.id, toId: target });
      if (!result.ok) {
        setMoveError(result.fieldErrors.toAccountId ?? result.message);
        return;
      }
      const to = others.find((other) => other.id === target)?.name ?? "the other account";
      toast.success(`Moved ${result.data.moved} ${result.data.moved === 1 ? "transaction" : "transactions"} to ${to}`);
      setBlocked(null);
      setMoveError(null);
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {account.name}?</DialogTitle>
          <DialogDescription>
            This can&apos;t be undone. An account with history can&apos;t be deleted, so past months never change.
          </DialogDescription>
        </DialogHeader>

        {blocked ? (
          <div className="space-y-3">
            <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">
              {blocked}
            </p>
            {others.length > 0 ? (
              <div className="space-y-1.5">
                <span id="move-target-label" className="text-sm font-medium">
                  Move transactions to…
                </span>
                <div className="flex gap-2">
                  <Select items={items} value={target || null} onValueChange={(next) => setTarget(next ?? "")}>
                    <SelectTrigger aria-labelledby="move-target-label" className="h-9 flex-1">
                      <SelectValue placeholder="Choose an account" />
                    </SelectTrigger>
                    <SelectContent>
                      {items.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="outline" onClick={move} disabled={pending || !target}>
                    Move
                  </Button>
                </div>
                {moveError ? <p className="text-sm text-destructive">{moveError}</p> : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
          <Button variant="destructive" onClick={remove} disabled={pending}>
            {pending ? "Working…" : "Delete"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
