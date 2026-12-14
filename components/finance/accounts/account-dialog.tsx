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
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACCOUNT_COLORS, ACCOUNT_ICONS, type AccountCardData } from "@/lib/finance/accounts";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPE_VALUES, DEFAULT_ACCOUNT_TYPE, FINANCE_LIMITS } from "@/lib/finance/constants";
import { minorToInput } from "@/lib/finance/transaction-form";
import { cn } from "@/lib/utils";

type Values = {
  name: string;
  type: string;
  icon: string;
  color: string;
};

function initialValues(account: AccountCardData | null): Values {
  return {
    name: account?.name ?? "",
    type: account?.type ?? DEFAULT_ACCOUNT_TYPE,
    icon: account?.icon ?? "",
    color: account?.color ?? "",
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

const TYPE_ITEMS = ACCOUNT_TYPE_VALUES.map((value) => ({ value, label: ACCOUNT_TYPE_LABELS[value] }));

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
        // Opening balance fields arrive with FT-ACCT-02; keep what is stored.
        openingBalance: account ? minorToInput(account.openingBalanceMinor) : "",
        openingDate: account?.openingDate ?? null,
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

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? `Edit ${account.name}` : "Add account"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Rename it or change how it looks. Balances are always worked out from its transactions."
              : "A bank account, cash, a wallet or a card. Each one keeps its own balance."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4" noValidate>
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
            <Select items={TYPE_ITEMS} value={values.type} onValueChange={(next) => change({ type: next ?? DEFAULT_ACCOUNT_TYPE })}>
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
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : isEdit ? "Save" : "Add account"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
