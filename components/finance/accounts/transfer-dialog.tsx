"use client";

import * as React from "react";
import { ArrowUpDown } from "lucide-react";
import { toast } from "sonner";

import { addTransaction } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FINANCE_LIMITS } from "@/lib/finance/constants";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import { cn } from "@/lib/utils";

// An account the dialog can move money between: active ones only (a transfer
// to or from an archived account is not allowed).
export type TransferAccount = { id: string; name: string; balance: number };

function withoutField(errors: Record<string, string>, field: string) {
  if (!(field in errors)) return errors;
  const next = { ...errors };
  delete next[field];
  return next;
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

function AccountField({
  id,
  label,
  items,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  items: { value: string; label: string }[];
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="space-y-1.5">
      <span id={`${id}-label`} className="text-sm font-medium">
        {label}
      </span>
      <Select items={items} value={value || null} onValueChange={(next) => onChange(next ?? "")}>
        <SelectTrigger
          id={id}
          aria-labelledby={`${id}-label`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-9 w-full"
        >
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
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

// "Cash conversion: Bank → Cash ₹5,000" (spec 7 FT-ACCT-03). Moves money
// between two accounts; it is never income or spend. Saved through the same
// action as the Transfer tab of the transaction dialog.
//
// Mounted while wanted and closed through onOpenChange(false).
export function TransferDialog({
  accounts,
  fromId,
  toId,
  today,
  onOpenChange,
}: {
  accounts: TransferAccount[];
  fromId?: string;
  toId?: string;
  today: string;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const [from, setFrom] = React.useState(fromId && accounts.some((a) => a.id === fromId) ? fromId : "");
  const [to, setTo] = React.useState(toId && toId !== fromId && accounts.some((a) => a.id === toId) ? toId : "");
  const [amount, setAmount] = React.useState("");
  const [date, setDate] = React.useState(today);
  const [note, setNote] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, startSubmit] = React.useTransition();
  const ids = React.useId();

  const fromAccount = accounts.find((account) => account.id === from);
  const toAccount = accounts.find((account) => account.id === to);
  const minor = amount.trim() === "" ? null : parseMoneyInput(amount);
  const items = (exclude: string) =>
    accounts.filter((account) => account.id !== exclude).map((account) => ({ value: account.id, label: account.name }));

  function clear(...fields: string[]) {
    setErrors((current) => fields.reduce(withoutField, current));
  }

  function changeFrom(next: string) {
    setFrom(next);
    if (next === to) setTo("");
    clear("accountId", "toAccountId");
  }

  function swap() {
    setFrom(to);
    setTo(from);
    clear("accountId", "toAccountId");
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startSubmit(async () => {
      const result = await addTransaction({
        kind: "transfer",
        amount,
        occurredOn: date,
        accountId: from,
        toAccountId: to,
        description: note.trim() || undefined,
      });
      if (!result.ok) {
        setErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
        return;
      }
      toast.success(`Transferred ${fromAccount?.name} → ${toAccount?.name}`, {
        description: minor === null ? undefined : formatMoney(minor),
      });
      handleOpenChange(false);
    });
  }

  const amountId = `${ids}-amount`;
  const dateId = `${ids}-date`;
  const noteId = `${ids}-note`;
  const showAfter = fromAccount && toAccount && minor !== null && minor > 0;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Transfer between accounts</DialogTitle>
          <DialogDescription>
            Moves money from one account to another. The total stays the same, and it isn&apos;t counted as income or
            spent.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div className="space-y-2">
            <AccountField
              id={`${ids}-from`}
              label="From"
              items={items(to)}
              value={from}
              error={errors.accountId}
              onChange={changeFrom}
            />
            <div className="flex justify-center">
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                aria-label="Swap From and To"
                onClick={swap}
                disabled={!from && !to}
              >
                <ArrowUpDown />
              </Button>
            </div>
            <AccountField
              id={`${ids}-to`}
              label="To"
              items={items(from)}
              value={to}
              error={errors.toAccountId}
              onChange={(next) => {
                setTo(next);
                clear("toAccountId");
              }}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={amountId}>
                Amount
              </label>
              <Input
                id={amountId}
                inputMode="decimal"
                autoComplete="off"
                placeholder="₹0"
                value={amount}
                onChange={(event) => {
                  setAmount(event.target.value);
                  clear("amount");
                }}
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={errors.amount ? `${amountId}-error` : undefined}
                autoFocus
              />
              <FieldError id={`${amountId}-error`} message={errors.amount} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={dateId}>
                Date
              </label>
              <DatePicker
                id={dateId}
                name="occurredOn"
                value={date}
                onValueChange={(next) => {
                  setDate(next);
                  clear("occurredOn");
                }}
                max={today}
                aria-invalid={Boolean(errors.occurredOn)}
                aria-describedby={errors.occurredOn ? `${dateId}-error` : undefined}
              />
              <FieldError id={`${dateId}-error`} message={errors.occurredOn} />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor={noteId}>
              Note <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id={noteId}
              rows={2}
              maxLength={FINANCE_LIMITS.maxDescription}
              placeholder="Cash conversion"
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
                clear("description");
              }}
            />
            <FieldError id={`${noteId}-error`} message={errors.description} />
          </div>

          {fromAccount && toAccount ? (
            <dl
              aria-live="polite"
              className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 gap-y-1.5 rounded-lg border bg-muted/40 p-3 text-sm"
            >
              <dt className="text-xs text-muted-foreground">Balance</dt>
              <dd className="text-right text-xs text-muted-foreground">Now</dd>
              <dd className="text-right text-xs text-muted-foreground">After</dd>
              {[
                { account: fromAccount, change: -1 },
                { account: toAccount, change: 1 },
              ].map(({ account, change }) => {
                const after = showAfter ? account.balance + change * minor : null;
                return (
                  <React.Fragment key={account.id}>
                    <dt className="truncate">{account.name}</dt>
                    <dd className="text-right tabular-nums text-muted-foreground">{formatMoney(account.balance)}</dd>
                    <dd className={cn("text-right font-medium tabular-nums", after !== null && after < 0 && "text-destructive")}>
                      {after === null ? "—" : formatMoney(after)}
                    </dd>
                  </React.Fragment>
                );
              })}
            </dl>
          ) : null}
          {showAfter ? (
            <p className="text-xs text-muted-foreground">
              Together they still hold {formatMoney(fromAccount.balance + toAccount.balance)}.
            </p>
          ) : null}

          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={submitting || !from || !to}>
              {submitting ? "Moving…" : "Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
