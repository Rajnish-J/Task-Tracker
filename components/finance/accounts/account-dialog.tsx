"use client";

import * as React from "react";
import { toast } from "sonner";

import { createAccount, updateAccount } from "@/app/finance-actions";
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
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ACCOUNT_COLORS,
  ACCOUNT_ICONS,
  describeOpeningImpact,
  openingDateError,
  openingImpact,
  openingMonth,
  type AccountCardData,
} from "@/lib/finance/accounts";
import {
  ACCOUNT_TYPE_LABELS,
  ACCOUNT_TYPE_VALUES,
  DEFAULT_ACCOUNT_TYPE,
  FINANCE_LIMITS,
} from "@/lib/finance/constants";
import { parseMoneyInput } from "@/lib/finance/money";
import { minorToInput } from "@/lib/finance/transaction-form";
import { cn } from "@/lib/utils";

type Values = {
  name: string;
  type: string;
  icon: string;
  color: string;
  openingBalance: string;
  // YYYY-MM-DD, or "" for "from the first transaction".
  openingDate: string;
};

function initialValues(account: AccountCardData | null): Values {
  return {
    name: account?.name ?? "",
    type: account?.type ?? DEFAULT_ACCOUNT_TYPE,
    icon: account?.icon ?? "",
    color: account?.color ?? "",
    openingBalance: account && account.openingBalanceMinor !== 0 ? minorToInput(account.openingBalanceMinor) : "",
    openingDate: account?.openingDate ?? "",
  };
}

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

const TYPE_ITEMS = ACCOUNT_TYPE_VALUES.map((value) => ({
  value,
  label: ACCOUNT_TYPE_LABELS[value],
}));

// Create or edit an account (spec 7 FT-ACCT-01). Mounted while it is wanted
// (keyed by the account) and closed through onOpenChange(false).
export function AccountDialog({
  account,
  onOpenChange,
}: {
  // null = a new account.
  account: AccountCardData | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const [values, setValues] = React.useState<Values>(() => initialValues(account));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, startSubmit] = React.useTransition();
  const ids = React.useId();
  const isEdit = account !== null;

  function change(patch: Partial<Values>) {
    setValues((current) => ({ ...current, ...patch }));
    setErrors((current) => Object.keys(patch).reduce(withoutField, current));
  }

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startSubmit(async () => {
      const input = {
        name: values.name,
        type: values.type,
        icon: values.icon || null,
        color: values.color || null,
        openingBalance: values.openingBalance,
        openingDate: values.openingDate || null,
      };
      const result = account ? await updateAccount({ id: account.id, ...input }) : await createAccount(input);
      if (!result.ok) {
        setErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
        return;
      }
      toast.success(isEdit ? `${values.name.trim()} updated` : `${values.name.trim()} added`);
      handleOpenChange(false);
    });
  }

  const nameId = `${ids}-name`;
  const balanceId = `${ids}-balance`;
  const dateId = `${ids}-date`;

  // What saving would do to the months (spec 7 FT-ACCT-02), and whether the
  // date is allowed, live as the person types.
  const firstActivityOn = account?.firstActivityOn ?? null;
  const typedBalance =
    values.openingBalance.trim() === "" ? 0 : parseMoneyInput(values.openingBalance, { allowNegative: true });
  const dateError = errors.openingDate ?? openingDateError(values.openingDate || null, firstActivityOn);
  const impact =
    typedBalance === null || dateError
      ? null
      : describeOpeningImpact(
          openingImpact(
            {
              balanceMinor: account?.openingBalanceMinor ?? 0,
              month: account ? openingMonth(account.openingDate, firstActivityOn) : null,
            },
            {
              balanceMinor: typedBalance,
              month: openingMonth(values.openingDate || null, firstActivityOn),
            },
          ),
        );

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${account.name}` : "Add account"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Rename it, change how it looks or correct its opening balance. Balances are worked out from its transactions."
              : "A bank account, cash, a wallet or a card. Each one keeps its own balance."}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="-mx-1" viewportClassName="max-h-[65svh]">
          <form onSubmit={submit} className="space-y-4 px-1" noValidate>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={nameId}>
                Name
              </label>
              <Input
                id={nameId}
                value={values.name}
                maxLength={FINANCE_LIMITS.maxNameLength}
                autoComplete="off"
                autoFocus
                placeholder="Bank"
                onChange={(event) => change({ name: event.target.value })}
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? `${nameId}-error` : undefined}
              />
              <FieldError id={`${nameId}-error`} message={errors.name} />
            </div>

            <div className="space-y-1.5">
              <span id={`${ids}-type-label`} className="text-sm font-medium">
                Type
              </span>
              <Select
                items={TYPE_ITEMS}
                value={values.type}
                onValueChange={(next) => change({ type: next ?? DEFAULT_ACCOUNT_TYPE })}
              >
                <SelectTrigger aria-labelledby={`${ids}-type-label`} className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPE_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldError id={`${ids}-type-error`} message={errors.type} />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={balanceId}>
                  Opening balance
                </label>
                <Input
                  id={balanceId}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="₹0"
                  value={values.openingBalance}
                  onChange={(event) => change({ openingBalance: event.target.value })}
                  aria-invalid={Boolean(errors.openingBalance)}
                  aria-describedby={errors.openingBalance ? `${balanceId}-error` : undefined}
                />
                <FieldError id={`${balanceId}-error`} message={errors.openingBalance} />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium" htmlFor={dateId}>
                  As of
                </label>
                <div className="flex gap-1.5">
                  <DatePicker
                    id={dateId}
                    name="openingDate"
                    value={values.openingDate}
                    onValueChange={(next) => change({ openingDate: next })}
                    max={firstActivityOn ?? undefined}
                    captionLayout="dropdown"
                    placeholder="First transaction"
                    aria-invalid={Boolean(dateError)}
                    aria-describedby={dateError ? `${dateId}-error` : undefined}
                  />
                  {values.openingDate ? (
                    <Button type="button" variant="ghost" size="sm" onClick={() => change({ openingDate: "" })}>
                      Clear
                    </Button>
                  ) : null}
                </div>
                <FieldError id={`${dateId}-error`} message={dateError ?? undefined} />
              </div>
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">
              What the account held before its first tracked transaction. It can be negative, like an overdrawn card.
              Leave the date empty to count it from the first transaction.
            </p>
            {impact ? (
              <p role="status" className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
                {impact}
              </p>
            ) : null}

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">
                Icon <span className="font-normal text-muted-foreground">(optional)</span>
              </legend>
              <div className="flex flex-wrap gap-1.5">
                {ACCOUNT_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    aria-pressed={values.icon === icon}
                    aria-label={`Icon ${icon}`}
                    onClick={() => change({ icon: values.icon === icon ? "" : icon })}
                    className={cn(
                      "flex size-9 cursor-pointer items-center justify-center rounded-lg border text-lg outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                      values.icon === icon && "border-primary bg-primary/10",
                    )}
                  >
                    {icon}
                  </button>
                ))}
              </div>
            </fieldset>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">
                Colour <span className="font-normal text-muted-foreground">(optional)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {ACCOUNT_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-pressed={values.color === color}
                    aria-label={`Colour ${color}`}
                    onClick={() => change({ color: values.color === color ? "" : color })}
                    className={cn(
                      "size-7 cursor-pointer rounded-full border-2 border-transparent outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring",
                      values.color === color && "ring-2 ring-foreground",
                    )}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
              <FieldError id={`${ids}-color-error`} message={errors.color ?? errors.icon} />
            </fieldset>

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={submitting || Boolean(dateError)}>
                {submitting ? "Saving…" : isEdit ? "Save" : "Add account"}
              </Button>
            </DialogFooter>
          </form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
