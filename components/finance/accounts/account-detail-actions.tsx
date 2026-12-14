"use client";

import * as React from "react";
import { ArrowLeftRight, Pencil, Plus, Scale } from "lucide-react";

import { AccountDialog } from "@/components/finance/accounts/account-dialog";
import { TransferDialog, type TransferAccount } from "@/components/finance/accounts/transfer-dialog";
import { ReconcileBalanceDialog } from "@/components/finance/reconcile-balance-dialog";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { Button } from "@/components/ui/button";
import type { AccountCardData } from "@/lib/finance/accounts";

type Open = "edit" | "transfer" | "reconcile" | null;

// The detail page's actions: Add, Transfer, Reconcile and Edit. An archived
// account can't take new rows, so it only offers Edit.
export function AccountDetailActions({
  account,
  transferAccounts,
  today,
}: {
  account: AccountCardData;
  transferAccounts: TransferAccount[];
  today: string;
}) {
  const { openAdd } = useTransactionDialog();
  const [open, setOpen] = React.useState<Open>(null);
  const [key, setKey] = React.useState(0);
  const show = (next: Open) => {
    setKey((current) => current + 1);
    setOpen(next);
  };
  const close = (isOpen: boolean) => {
    if (!isOpen) setOpen(null);
  };

  return (
    <>
      {account.archived ? null : (
        <>
          <Button size="sm" onClick={() => openAdd({ kind: "expense", accountId: account.id })}>
            <Plus />
            Add
          </Button>
          {transferAccounts.length >= 2 ? (
            <Button size="sm" variant="outline" onClick={() => show("transfer")}>
              <ArrowLeftRight />
              Transfer
            </Button>
          ) : null}
          <Button size="sm" variant="outline" onClick={() => show("reconcile")}>
            <Scale />
            Reconcile
          </Button>
        </>
      )}
      <Button size="sm" variant="outline" onClick={() => show("edit")}>
        <Pencil />
        Edit
      </Button>
      {open === "edit" ? <AccountDialog key={key} account={account} onOpenChange={close} /> : null}
      {open === "transfer" ? (
        <TransferDialog key={key} accounts={transferAccounts} fromId={account.id} today={today} onOpenChange={close} />
      ) : null}
      {open === "reconcile" ? (
        <ReconcileBalanceDialog
          key={key}
          accountId={account.id}
          accountName={account.name}
          today={today}
          trigger={null}
          defaultOpen
          onOpenChange={close}
        />
      ) : null}
    </>
  );
}
