"use client";

import * as React from "react";
import { toast } from "sonner";

import { createRule, updateRule } from "@/app/finance-actions";
import { AccountSelect, Chip, FieldError } from "@/components/finance/transaction-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  FINANCE_LIMITS,
  RECURRING_KIND_LABELS,
  RECURRING_KIND_VALUES,
  RECURRING_MODE_LABELS,
  RECURRING_MODE_VALUES,
  type RecurringKind,
  type RecurringMode,
} from "@/lib/finance/constants";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import { ordinal } from "@/lib/finance/recurring";
import { categoryChips, subcategoryChips, type TransactionFormData } from "@/lib/finance/transaction-form";

// What the form edits, as typed. Months are "YYYY-MM"; an empty end month
// means the rule runs until it is paused or deleted.
export type RuleFormValues = {
  kind: RecurringKind;
  amount: string;
  accountId: string;
  toAccountId: string;
  categoryId: string;
  subcategoryId: string;
  description: string;
  dayOfMonth: string;
  startMonth: string;
  endMonth: string;
  mode: RecurringMode;
};

// The rule being edited as stored, so an archived account or category it
// already uses stays selectable.
export type RuleOriginal = {
  id: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
};

const isKind = (value: unknown): value is RecurringKind =>
  typeof value === "string" && (RECURRING_KIND_VALUES as readonly string[]).includes(value);

// A blank new rule: expense, the default account, today's day, this month.
export function blankRuleValues(data: TransactionFormData, today: string): RuleFormValues {
  const open = data.accounts.filter((account) => !account.archived);
  const accountId = open.find((account) => account.id === data.defaultAccountId)?.id ?? open[0]?.id ?? "";
  return {
    kind: "expense",
    amount: "",
    accountId,
    toAccountId: "",
    categoryId: "",
    subcategoryId: "",
    description: "",
    dayOfMonth: String(Number(today.slice(8))),
    startMonth: today.slice(0, 7),
    endMonth: "",
    mode: "confirm",
  };
}

export function RuleForm({
  data,
  initialValues,
  original,
  idPrefix,
  onSaved,
  onCancel,
}: {
  data: TransactionFormData;
  initialValues: RuleFormValues;
  original?: RuleOriginal;
  idPrefix: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [values, setValues] = React.useState(initialValues);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, startSubmit] = React.useTransition();
  const editing = original !== undefined;
  const isTransfer = values.kind === "transfer";
  const categoryKind = values.kind === "income" ? "income" : "expense";
  const parsedMinor = values.amount.trim() === "" ? null : parseMoneyInput(values.amount);
  const day = Number(values.dayOfMonth);

  const keepCategory = original && !isTransfer ? original.categoryId : null;
  const chips = React.useMemo(
    () => categoryChips(data.categories, categoryKind, data.usage, keepCategory),
    [data.categories, data.usage, categoryKind, keepCategory],
  );
  const keepSubcategory = original?.categoryId === values.categoryId ? original?.subcategoryId : null;
  const subChips = React.useMemo(
    () => (values.categoryId ? subcategoryChips(data.categories, values.categoryId, keepSubcategory) : []),
    [data.categories, values.categoryId, keepSubcategory],
  );
  const accountItems = data.accounts
    .filter((account) => !account.archived || account.id === original?.accountId || account.id === original?.toAccountId)
    .map((account) => ({ value: account.id, label: account.name }));
  const toAccountItems = accountItems.filter((item) => item.value !== values.accountId);

  function patch(next: Partial<RuleFormValues>, clear: string[] = []) {
    setValues((current) => ({ ...current, ...next }));
    if (clear.length > 0) {
      setErrors((current) => {
        const copy = { ...current };
        for (const key of clear) delete copy[key];
        return copy;
      });
    }
  }

  function changeKind(next: string) {
    if (!isKind(next) || next === values.kind) return;
    patch({ kind: next, categoryId: "", subcategoryId: "", toAccountId: next === "transfer" ? values.toAccountId : "" }, [
      "categoryId",
      "subcategoryId",
      "toAccountId",
    ]);
  }

  function submit() {
    setErrors({});
    startSubmit(async () => {
      const input = {
        kind: values.kind,
        amount: values.amount,
        accountId: values.accountId,
        toAccountId: isTransfer ? values.toAccountId : undefined,
        categoryId: isTransfer ? undefined : values.categoryId,
        subcategoryId: isTransfer ? undefined : values.subcategoryId,
        description: values.description,
        dayOfMonth: values.dayOfMonth,
        startMonth: values.startMonth,
        endMonth: values.endMonth,
        mode: values.mode,
      };
      const result = original ? await updateRule({ ...input, id: original.id }) : await createRule(input);
      if (!result.ok) {
        // Deleted in another tab: nothing left to edit.
        if (result.code === "not_found" && Object.keys(result.fieldErrors).length === 0) {
          toast.error(result.message);
          onSaved();
          return;
        }
        setErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
        return;
      }
      toast.success(editing ? "Recurring item updated" : "Recurring item added", {
        description: parsedMinor ? `${formatMoney(parsedMinor)} on the ${ordinal(day)} of every month.` : undefined,
      });
      onSaved();
    });
  }

  const id = (field: string) => `${idPrefix}-${field}`;

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!submitting) submit();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[70svh] md:max-h-[60svh]">
        <div className="flex flex-col gap-4 px-4 pb-4">
          <Tabs value={values.kind} onValueChange={changeKind}>
            <TabsList className="w-full">
              {RECURRING_KIND_VALUES.map((kind) => (
                <TabsTrigger key={kind} value={kind} className="flex-1">
                  {RECURRING_KIND_LABELS[kind]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("amount")} className="text-sm font-medium">
              Amount
            </label>
            <Input
              id={id("amount")}
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              value={values.amount}
              onChange={(event) => patch({ amount: event.target.value }, ["amount"])}
              aria-invalid={errors.amount ? true : undefined}
              aria-describedby={errors.amount ? id("amount-error") : undefined}
              className="h-12 text-2xl font-semibold tabular-nums md:text-2xl"
            />
            <p className="min-h-5 text-sm text-muted-foreground tabular-nums">
              {parsedMinor ? formatMoney(parsedMinor) : null}
            </p>
            <FieldError id={id("amount-error")} message={errors.amount} />
          </div>

          {isTransfer ? null : (
            <div className="flex flex-col gap-2">
              <span id={id("category-label")} className="text-sm font-medium">
                Category
              </span>
              <div role="group" aria-labelledby={id("category-label")} className="flex flex-wrap gap-1.5">
                {chips.map((category) => (
                  <Chip
                    key={category.id}
                    selected={values.categoryId === category.id}
                    onClick={() =>
                      patch({ categoryId: category.id === values.categoryId ? "" : category.id, subcategoryId: "" }, [
                        "categoryId",
                        "subcategoryId",
                      ])
                    }
                  >
                    <span aria-hidden="true">{category.icon ?? "🏷️"}</span>
                    {category.name}
                  </Chip>
                ))}
                {chips.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No {categoryKind} categories yet.</p>
                ) : null}
              </div>
              {subChips.length > 0 ? (
                <div role="group" aria-label="Subcategory" className="flex flex-wrap gap-1.5 border-l-2 pl-3">
                  {subChips.map((sub) => (
                    <Chip
                      key={sub.id}
                      size="sm"
                      selected={values.subcategoryId === sub.id}
                      onClick={() =>
                        patch({ subcategoryId: values.subcategoryId === sub.id ? "" : sub.id }, ["subcategoryId"])
                      }
                    >
                      {sub.name}
                    </Chip>
                  ))}
                </div>
              ) : null}
              <FieldError id={id("category-error")} message={errors.categoryId ?? errors.subcategoryId} />
            </div>
          )}

          <div className={isTransfer ? "grid gap-3 sm:grid-cols-2" : "grid gap-3"}>
            <AccountSelect
              id={id("account")}
              label={isTransfer ? "From" : "Account"}
              items={accountItems}
              value={values.accountId}
              error={errors.accountId}
              onChange={(accountId) =>
                patch(
                  { accountId, toAccountId: values.toAccountId === accountId ? "" : values.toAccountId },
                  ["accountId", "toAccountId"],
                )
              }
            />
            {isTransfer ? (
              <AccountSelect
                id={id("to-account")}
                label="To"
                items={toAccountItems}
                value={values.toAccountId}
                error={errors.toAccountId}
                onChange={(toAccountId) => patch({ toAccountId }, ["toAccountId"])}
              />
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("day")} className="text-sm font-medium">
              Day of month
            </label>
            <Input
              id={id("day")}
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={values.dayOfMonth}
              onChange={(event) => patch({ dayOfMonth: event.target.value }, ["dayOfMonth"])}
              aria-invalid={errors.dayOfMonth ? true : undefined}
              aria-describedby={id("day-hint")}
              className="w-28"
            />
            <p id={id("day-hint")} className="text-xs text-muted-foreground">
              {day >= 29 && day <= 31
                ? "Shorter months use their last day."
                : Number.isInteger(day) && day >= 1
                  ? `Due on the ${ordinal(day)} of every month.`
                  : "A day from 1 to 31."}
            </p>
            <FieldError id={id("day-error")} message={errors.dayOfMonth} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor={id("start")} className="text-sm font-medium">
                Starts
              </label>
              <Input
                id={id("start")}
                type="month"
                value={values.startMonth}
                onChange={(event) => patch({ startMonth: event.target.value }, ["startMonth", "endMonth"])}
                aria-invalid={errors.startMonth ? true : undefined}
              />
              <FieldError id={id("start-error")} message={errors.startMonth} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={id("end")} className="text-sm font-medium">
                Ends <span className="font-normal text-muted-foreground">(optional)</span>
              </label>
              <Input
                id={id("end")}
                type="month"
                value={values.endMonth}
                onChange={(event) => patch({ endMonth: event.target.value }, ["endMonth"])}
                aria-invalid={errors.endMonth ? true : undefined}
              />
              <FieldError id={id("end-error")} message={errors.endMonth} />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <span id={id("mode-label")} className="text-sm font-medium">
              When it is due
            </span>
            <div role="group" aria-labelledby={id("mode-label")} className="flex flex-wrap gap-1.5">
              {RECURRING_MODE_VALUES.map((mode) => (
                <Chip key={mode} selected={values.mode === mode} onClick={() => patch({ mode }, ["mode"])}>
                  {RECURRING_MODE_LABELS[mode]}
                </Chip>
              ))}
            </div>
            <FieldError id={id("mode-error")} message={errors.mode} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("description")} className="text-sm font-medium">
              Description <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id={id("description")}
              autoComplete="off"
              maxLength={FINANCE_LIMITS.maxDescription + 20}
              value={values.description}
              onChange={(event) => patch({ description: event.target.value }, ["description"])}
              aria-invalid={errors.description ? true : undefined}
            />
            <FieldError id={id("description-error")} message={errors.description} />
          </div>

          {editing ? (
            <p className="text-xs text-muted-foreground">
              Changes apply from the next item. Transactions already posted are not changed.
            </p>
          ) : null}
        </div>
      </ScrollArea>

      <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:flex-row sm:items-center sm:justify-end md:pb-4">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}
