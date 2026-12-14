"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeftRight, Banknote, CreditCard, Landmark, MoreHorizontal, Plus, Scale, Wallet, CircleDollarSign } from "lucide-react";

import { ReconcileBalanceDialog } from "@/components/finance/reconcile-balance-dialog";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { formatMoney } from "@/lib/finance/money";
import type { AccountStrip, AccountStripItem } from "@/lib/finance/overview";
import { cn } from "@/lib/utils";

// The account strip (spec 4 FT-OVER-02): each account's closing for the
// selected month (the balance "so far" in the current month) and the month's
// net change, with quick actions. The total equals the hero's Remaining.

const TYPE_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  bank: Landmark,
  cash: Banknote,
  wallet: Wallet,
  card: CreditCard,
  other: CircleDollarSign,
};

function AccountIcon({ item }: { item: AccountStripItem }) {
  const Icon = TYPE_ICON[item.type] ?? CircleDollarSign;
  return (
    <span
      aria-hidden
      className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-base text-sky-600 dark:bg-sky-400/15 dark:text-sky-400"
    >
      {item.icon ? item.icon : <Icon className="size-4" />}
    </span>
  );
}

function NetChange({ value }: { value: number }) {
  if (value === 0) return <span className="text-muted-foreground">No change</span>;
  return (
    <span className={cn(value > 0 ? "text-emerald-700 dark:text-emerald-400" : "text-muted-foreground")}>
      {formatMoney(value, { sign: true })}
    </span>
  );
}

// The ⋯ menu. Add transaction and Transfer need the spec 5 dialogs, so they
// are disabled until then. Reconcile mounts its dialog after the menu closes.
function AccountActions({ item, onReconcile }: { item: AccountStripItem; onReconcile: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${item.name}`}
        className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{item.name}</DropdownMenuLabel>
          <DropdownMenuItem disabled>
            <Plus />
            <span className="flex flex-col">
              Add transaction
              <span className="text-xs text-muted-foreground">Arrives with the Transactions page</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem disabled>
            <ArrowLeftRight />
            <span className="flex flex-col">
              Transfer
              <span className="text-xs text-muted-foreground">Arrives with the Transactions page</span>
            </span>
          </DropdownMenuItem>
          <DropdownMenuItem disabled={item.archived} onClick={onReconcile}>
            <Scale />
            Reconcile balance
          </DropdownMenuItem>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href={`/finance/accounts/${item.id}`} />}>
          <Landmark />
          View account
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useReconcile(today: string) {
  const [target, setTarget] = React.useState<AccountStripItem | null>(null);
  const dialog = target ? (
    <ReconcileBalanceDialog
      key={target.id}
      accountId={target.id}
      accountName={target.name}
      today={today}
      trigger={null}
      defaultOpen
      onOpenChange={(open) => {
        if (!open) setTarget(null);
      }}
    />
  ) : null;
  return { dialog, reconcile: setTarget };
}

// One account: a single inline line under the hero instead of a card.
function SingleAccountLine({ item, today }: { item: AccountStripItem; today: string }) {
  const { dialog, reconcile } = useReconcile(today);
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card/80 px-4 py-2.5 text-sm backdrop-blur">
      <AccountIcon item={item} />
      <span className="min-w-0 flex-1 truncate font-medium">{item.name}</span>
      <span className="text-xs tabular-nums">
        <NetChange value={item.netChange} />
      </span>
      <span className={cn("font-semibold tabular-nums", item.balance < 0 && "text-destructive")}>
        {formatMoney(item.balance)}
      </span>
      <AccountActions item={item} onReconcile={() => reconcile(item)} />
      {dialog}
    </div>
  );
}

export function AccountStripCard({
  strip,
  today,
  isCurrentMonth,
}: {
  strip: AccountStrip;
  today: string;
  isCurrentMonth: boolean;
}) {
  const { dialog, reconcile } = useReconcile(today);

  if (strip.items.length === 1) return <SingleAccountLine item={strip.items[0]} today={today} />;

  return (
    <Card className="min-w-0 bg-card/80 backdrop-blur">
      <CardHeader>
        <CardTitle>Accounts</CardTitle>
        <CardAction className="text-right">
          <p className={cn("font-semibold tabular-nums", strip.total < 0 && "text-destructive")}>
            {formatMoney(strip.total)}
          </p>
          <p className="text-xs text-muted-foreground">{isCurrentMonth ? "total so far" : "total at month end"}</p>
        </CardAction>
      </CardHeader>
      <CardContent className="min-w-0">
        {strip.items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No active accounts.</p>
        ) : (
          // Phones scroll the cards sideways; wider screens list them.
          <ScrollArea className="-mx-1">
            <ul className="flex gap-2 px-1 pb-2 md:flex-col md:pb-0">
              {strip.items.map((item) => (
                <li
                  key={item.id}
                  className={cn(
                    "flex w-56 shrink-0 items-center gap-3 rounded-lg border bg-background/40 p-2.5 md:w-auto",
                    item.archived && "opacity-60",
                  )}
                >
                  <AccountIcon item={item} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {item.name}
                      {item.archived ? <span className="ml-1.5 text-xs text-muted-foreground">Archived</span> : null}
                    </p>
                    <p className="text-xs tabular-nums">
                      <NetChange value={item.netChange} />
                    </p>
                  </div>
                  <span className={cn("text-sm font-semibold tabular-nums", item.balance < 0 && "text-destructive")}>
                    {formatMoney(item.balance)}
                  </span>
                  <AccountActions item={item} onReconcile={() => reconcile(item)} />
                </li>
              ))}
            </ul>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        )}
      </CardContent>
      {dialog}
    </Card>
  );
}
