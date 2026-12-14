"use client";

import * as React from "react";
import Link from "next/link";
import { Archive, ArrowLeftRight, GripVertical, MoreHorizontal, Pencil, Plus, Scale, Trash2 } from "lucide-react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

import { AccountIcon } from "@/components/finance/accounts/account-icon";
import { AccountSparkline } from "@/components/finance/accounts/account-sparkline";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import type { AccountCardData } from "@/lib/finance/accounts";
import { ACCOUNT_TYPE_LABELS } from "@/lib/finance/constants";
import { formatMoney } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

function NetChange({ value }: { value: number }) {
  if (value === 0) return <span className="text-muted-foreground">No change this month</span>;
  return (
    <span className={cn(value > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
      {formatMoney(value, { sign: true })} this month
    </span>
  );
}

export type AccountCardActions = {
  onEdit: (account: AccountCardData) => void;
  onReconcile: (account: AccountCardData) => void;
  onTransfer: (account: AccountCardData) => void;
  onArchive: (account: AccountCardData) => void;
  onDelete: (account: AccountCardData) => void;
};

function CardMenu({ account, actions }: { account: AccountCardData; actions: AccountCardActions }) {
  const { openAdd } = useTransactionDialog();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${account.name}`}
        className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{account.name}</DropdownMenuLabel>
          <DropdownMenuItem onClick={() => actions.onEdit(account)}>
            <Pencil />
            Edit
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openAdd({ kind: "expense", accountId: account.id })}>
            <Plus />
            Add transaction
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => actions.onTransfer(account)}>
            <ArrowLeftRight />
            Transfer
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => actions.onReconcile(account)}>
            <Scale />
            Reconcile balance
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => actions.onArchive(account)}>
          <Archive />
          Archive
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" onClick={() => actions.onDelete(account)}>
          <Trash2 />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// One account: icon, name, type, balance, this month's change and a sparkline
// of the last six closings. The grip drags it; the name opens its page.
export function AccountCard({ account, actions }: { account: AccountCardData; actions: AccountCardActions }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: account.id });
  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : undefined,
  };

  return (
    <li
      ref={setNodeRef}
      style={style}
      className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card/80 p-4 backdrop-blur"
    >
      <div className="flex items-start gap-3">
        <AccountIcon type={account.type} icon={account.icon} color={account.color} />
        <div className="min-w-0 flex-1">
          <Link
            href={`/finance/accounts/${account.id}`}
            className="block truncate font-medium outline-none hover:underline focus-visible:underline"
          >
            {account.name}
          </Link>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {ACCOUNT_TYPE_LABELS[account.type]}
            {account.isDefault ? <Badge variant="secondary">Default</Badge> : null}
          </p>
        </div>
        <button
          type="button"
          aria-label={`Reorder ${account.name}`}
          className="flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <CardMenu account={account} actions={actions} />
      </div>
      <div>
        <p className={cn("text-2xl font-semibold tabular-nums", account.balance < 0 && "text-destructive")}>
          {formatMoney(account.balance)}
        </p>
        <p className="text-xs tabular-nums">
          <NetChange value={account.netChange} />
        </p>
      </div>
      <AccountSparkline values={account.closings} />
    </li>
  );
}
