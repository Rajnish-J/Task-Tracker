"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { addTransaction, updateTransaction } from "@/app/finance-actions";
import { NewCategoryChip } from "@/components/finance/new-category-chip";
import { currentTimeOfDay } from "@/components/health/log-time-field";
import { useDeleteTransactions } from "@/components/finance/use-delete-transactions";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TimePicker } from "@/components/ui/time-picker";
import { BUDGET_PCT_TEXT } from "@/components/finance/budgets/budget-meter";
import { budgetHintText, budgetWarningText } from "@/lib/finance/budgets";
import { FINANCE_LIMITS, type TransactionKind } from "@/lib/finance/constants";
import { formatMoney, parseMoneyInput } from "@/lib/finance/money";
import {
  carryForwardImpact,
  categoryChips,
  ENTRY_KINDS,
  impactMessage,
  isEntryKind,
  minorToInput,
  pastMonthHint,
  recentLabel,
  savedToast,
  subcategoryChips,
  suggestDescriptions,
  yesterdayOf,
  type RecentCombo,
  type EntryKind,
  type TransactionFormData,
} from "@/lib/finance/transaction-form";
import { addYearsIso } from "@/lib/health/dates";
import { cn } from "@/lib/utils";

// What the form edits. Everything is text, as typed; the server parses it.
export type TransactionFormValues = {
  kind: EntryKind;
  amount: string;
  categoryId: string;
  subcategoryId: string;
  accountId: string;
  toAccountId: string;
  occurredOn: string;
  // "HH:mm", or "" for none (on a new entry: not chosen yet).
  occurredTime: string;
  description: string;
};

// What an edit starts from, kept to compare against (the impact line) and to
// keep an archived account or category that the row already uses selectable.
export type TransactionOriginal = {
  id: string;
  kind: TransactionKind;
  amountMinor: number;
  occurredOn: string;
  accountId: string;
  toAccountId: string | null;
  categoryId: string | null;
  subcategoryId: string | null;
  imported: boolean;
  // What the delete toast calls it.
  label: string;
};

const KIND_STORAGE_KEY = "finance-add-kind";
const ACCOUNT_STORAGE_KEY = "finance-add-account";

function readStored(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or a full quota: the preference just isn't remembered.
  }
}

// The values a fresh "add" starts with: the last used tab and account (when
// they still exist), else expense and the default account, with `prefill`
// from a deep link on top.
export function initialAddValues(
  data: TransactionFormData,
  defaultDate: string,
  prefill: Partial<TransactionFormValues> = {},
): TransactionFormValues {
  const storedKind = readStored(KIND_STORAGE_KEY);
  const open = data.accounts.filter((account) => !account.archived);
  const usable = (id: string | null | undefined) => (id && open.some((account) => account.id === id) ? id : null);
  const accountId =
    usable(prefill.accountId) ?? usable(readStored(ACCOUNT_STORAGE_KEY)) ?? usable(data.defaultAccountId) ?? open[0]?.id ?? "";
  return {
    kind: prefill.kind ?? (isEntryKind(storedKind) ? storedKind : "expense"),
    amount: prefill.amount ?? "",
    categoryId: prefill.categoryId ?? "",
    subcategoryId: prefill.subcategoryId ?? "",
    accountId,
    toAccountId: prefill.toAccountId ?? "",
    occurredOn: prefill.occurredOn ?? defaultDate,
    occurredTime: prefill.occurredTime ?? "",
    description: prefill.description ?? "",
  };
}

const KIND_LABELS: Record<EntryKind, string> = { expense: "Expense", income: "Income", transfer: "Transfer" };

// The add / edit form: tabs, a big amount field, category chips, account(s),
// a date, an optional time and a description, with Save (Enter) and Save & add another
// (Ctrl/⌘+Enter). Inline errors sit under their field; the footer stays
// pinned under a scrolling body.
export function TransactionForm({
  data,
  today,
  initialValues,
  original,
  idPrefix,
  onSaved,
  onCancel,
}: {
  data: TransactionFormData;
  today: string;
  initialValues: TransactionFormValues;
  // Set in edit mode: the row being edited as it is stored.
  original?: TransactionOriginal;
  idPrefix: string;
  // `again`: the dialog stays open for the next one.
  onSaved: (again: boolean) => void;
  onCancel: () => void;
}) {
  const [values, setValues] = React.useState(initialValues);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, startSubmit] = React.useTransition();
  const amountRef = React.useRef<HTMLInputElement>(null);
  const [descriptionFocused, setDescriptionFocused] = React.useState(false);

  const editing = original !== undefined;
  // Until the time is picked or cleared, a new entry dated today shows the
  // current time and one on an earlier day shows none.
  const [timeTouched, setTimeTouched] = React.useState(editing || initialValues.occurredTime !== "");
  const [clock, setClock] = React.useState(currentTimeOfDay);
  const occurredTime = timeTouched ? values.occurredTime : values.occurredOn === today ? clock : "";
  const isAdjustment = original?.kind === "adjustment";
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);
  const { remove, pending: deleting } = useDeleteTransactions();
  const isTransfer = values.kind === "transfer";
  const categoryKind = values.kind === "income" ? "income" : "expense";
  const parsedMinor =
    values.amount.trim() === "" ? null : parseMoneyInput(values.amount, { allowNegative: isAdjustment });
  const amountPreview = parsedMinor !== null && parsedMinor !== 0 ? formatMoney(parsedMinor) : null;

  // Rows keep using an archived account or category they already have.
  const keepCategory = original?.kind === categoryKind ? original.categoryId : null;
  const chips = React.useMemo(
    () => categoryChips(data.categories, categoryKind, data.usage, keepCategory),
    [data.categories, data.usage, categoryKind, keepCategory],
  );
  const keepSubcategory = original?.categoryId === values.categoryId ? original?.subcategoryId : null;
  const subChips = React.useMemo(
    () => (values.categoryId ? subcategoryChips(data.categories, values.categoryId, keepSubcategory) : []),
    [data.categories, values.categoryId, keepSubcategory],
  );
  const openAccounts = data.accounts.filter(
    (account) => !account.archived || account.id === original?.accountId || account.id === original?.toAccountId,
  );
  const accountItems = openAccounts.map((account) => ({ value: account.id, label: account.name }));
  const toAccountItems = accountItems.filter((item) => item.value !== values.accountId);
  const suggestions = React.useMemo(
    () => (descriptionFocused ? suggestDescriptions(data.descriptions, values.categoryId || null, values.description) : []),
    [data.descriptions, values.categoryId, values.description, descriptionFocused],
  );
  const dateHint = editing ? null : pastMonthHint(values.occurredOn, today);
  // Spec 8 FT-BUDGET-03: where the chosen category stands against its budget
  // (a new expense dated in the current month only; an edit's own amount is
  // already in the spend).
  const standing = !editing && values.kind === "expense" ? data.budgets.byCategory[values.categoryId] : undefined;
  const budgetHint =
    standing && values.occurredOn.startsWith(data.budgets.month)
      ? budgetHintText(
          data.categories.find((c) => c.id === values.categoryId)?.name ?? "This category",
          standing.budgetMinor,
          standing.spentMinor,
          parsedMinor,
        )
      : null;
  // Editing a row from a past month: what the change does to the months after.
  const impact =
    original && parsedMinor !== null && parsedMinor !== 0 && /^\d{4}-\d{2}-\d{2}$/.test(values.occurredOn)
      ? carryForwardImpact(
          { occurredOn: original.occurredOn, kind: original.kind, amountMinor: original.amountMinor },
          {
            occurredOn: values.occurredOn,
            kind: isAdjustment ? "adjustment" : values.kind,
            amountMinor: parsedMinor,
          },
          today,
        )
      : null;

  function patch(next: Partial<TransactionFormValues>, clear: string[] = []) {
    setValues((current) => ({ ...current, ...next }));
    if (clear.length > 0) {
      setErrors((current) => {
        const copy = { ...current };
        for (const key of clear) delete copy[key];
        return copy;
      });
    }
  }

  function changeTime(next: string) {
    setTimeTouched(true);
    patch({ occurredTime: next }, ["occurredTime"]);
  }

  function changeKind(next: string) {
    if (!isEntryKind(next) || next === values.kind) return;
    // A category belongs to one kind, so switching between expense and income
    // (or to a transfer) clears it; the account stays.
    patch(
      {
        kind: next,
        categoryId: "",
        subcategoryId: "",
        toAccountId: next === "transfer" ? values.toAccountId : "",
      },
      ["categoryId", "subcategoryId", "toAccountId"],
    );
    if (!editing) writeStored(KIND_STORAGE_KEY, next);
  }

  // One tap fills the form from a combination logged often lately. The date
  // stays; so does the account unless that one is gone or archived.
  function applyRecent(combo: RecentCombo) {
    const accountOpen = openAccounts.some((account) => account.id === combo.accountId && !account.archived);
    patch(
      {
        kind: combo.kind,
        amount: minorToInput(combo.amountMinor),
        categoryId: combo.categoryId,
        subcategoryId: combo.subcategoryId ?? "",
        description: combo.description ?? "",
        toAccountId: "",
        ...(accountOpen ? { accountId: combo.accountId } : {}),
      },
      ["amount", "categoryId", "subcategoryId", "description", "accountId", "toAccountId"],
    );
    amountRef.current?.focus();
  }

  function chooseCategory(id: string) {
    patch({ categoryId: id === values.categoryId ? "" : id, subcategoryId: "" }, ["categoryId", "subcategoryId"]);
    // Back to the amount, so Enter saves ("type 50, pick a category, Enter").
    amountRef.current?.focus();
  }

  function submit(again: boolean) {
    setErrors({});
    startSubmit(async () => {
      if (original) {
        const result = await updateTransaction({
          id: original.id,
          kind: isAdjustment ? "adjustment" : values.kind,
          amount: values.amount,
          occurredOn: values.occurredOn,
          occurredTime,
          accountId: isAdjustment ? undefined : values.accountId,
          toAccountId: isTransfer ? values.toAccountId : undefined,
          categoryId: isTransfer || isAdjustment ? undefined : values.categoryId,
          subcategoryId: isTransfer || isAdjustment ? undefined : values.subcategoryId,
          description: values.description,
        });
        if (!result.ok) {
          // Deleted in another tab or by a repeat tap: nothing left to edit.
          if (result.code === "not_found" && Object.keys(result.fieldErrors).length === 0) {
            toast.error("This transaction no longer exists.");
            onSaved(false);
            return;
          }
          setErrors(result.fieldErrors);
          if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
          return;
        }
        // An unchanged save writes nothing and says nothing.
        if (result.data.changed) toast.success(isAdjustment ? "Adjustment updated" : "Transaction updated");
        onSaved(false);
        return;
      }
      const result = await addTransaction({
        kind: values.kind,
        amount: values.amount,
        occurredOn: values.occurredOn,
        // Left alone, "now" means the moment of saving, not of opening.
        occurredTime: !timeTouched && occurredTime ? currentTimeOfDay() : occurredTime,
        accountId: values.accountId,
        toAccountId: isTransfer ? values.toAccountId : undefined,
        categoryId: isTransfer ? undefined : values.categoryId,
        subcategoryId: isTransfer ? undefined : values.subcategoryId,
        description: values.description,
      });
      if (!result.ok) {
        setErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
        return;
      }
      writeStored(ACCOUNT_STORAGE_KEY, values.accountId);
      if (result.data.budget) {
        const warn = result.data.budget.level === "over" ? toast.error : toast.warning;
        warn(budgetWarningText(result.data.budget));
      }
      const category = data.categories.find((c) => c.id === values.categoryId);
      const subcategory = data.categories.find((c) => c.id === values.subcategoryId);
      toast.success(
        savedToast(values.kind, parsedMinor ?? 0, {
          category: category?.name,
          subcategory: subcategory?.name,
          from: data.accounts.find((a) => a.id === values.accountId)?.name,
          to: data.accounts.find((a) => a.id === values.toAccountId)?.name,
        }),
      );
      if (again) {
        // Keeps the tab, account, category and date; clears what differs.
        setValues((current) => ({ ...current, amount: "", description: "" }));
        setClock(currentTimeOfDay());
        amountRef.current?.focus();
      }
      onSaved(again);
    });
  }

  const id = (field: string) => `${idPrefix}-${field}`;
  const earliest = addYearsIso(today, -FINANCE_LIMITS.maxYearsBack);

  return (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!submitting) submit(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
          event.preventDefault();
          if (!submitting) submit(!editing);
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-[70svh] md:max-h-[60svh]">
        <div className="flex flex-col gap-4 px-4 pb-4">
          {editing || data.recent.length === 0 ? null : (
            <div className="flex flex-col gap-1.5">
              <span id={id("recent-label")} className="text-xs font-medium text-muted-foreground">
                Recent
              </span>
              <div role="group" aria-labelledby={id("recent-label")} className="flex flex-wrap gap-1.5">
                {data.recent.map((combo) => (
                  <Chip
                    key={`${combo.kind}-${combo.categoryId}-${combo.subcategoryId}-${combo.amountMinor}-${combo.description}`}
                    size="sm"
                    onClick={() => applyRecent(combo)}
                  >
                    <span aria-hidden="true">
                      {data.categories.find((c) => c.id === combo.categoryId)?.icon ?? "🏷️"}
                    </span>
                    {recentLabel(combo, data.categories)}
                  </Chip>
                ))}
              </div>
            </div>
          )}

          {isAdjustment ? (
            <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
              A balance adjustment from reconciling. A negative amount lowers the balance.
            </p>
          ) : (
            <Tabs value={values.kind} onValueChange={changeKind}>
              <TabsList className="w-full">
                {ENTRY_KINDS.map((kind) => (
                  <TabsTrigger key={kind} value={kind} className="flex-1">
                    {KIND_LABELS[kind]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          )}

          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("amount")} className="text-sm font-medium">
              Amount
            </label>
            <Input
              ref={amountRef}
              id={id("amount")}
              autoFocus
              inputMode={isAdjustment ? "text" : "decimal"}
              autoComplete="off"
              placeholder="0"
              value={values.amount}
              onChange={(event) => patch({ amount: event.target.value }, ["amount"])}
              aria-invalid={errors.amount ? true : undefined}
              aria-describedby={errors.amount ? id("amount-error") : id("amount-preview")}
              className="h-14 text-3xl font-semibold tabular-nums md:text-3xl"
            />
            <p id={id("amount-preview")} className="min-h-5 text-sm text-muted-foreground tabular-nums">
              {amountPreview}
            </p>
            <FieldError id={id("amount-error")} message={errors.amount} />
          </div>

          {isTransfer || isAdjustment ? null : (
            <div className="flex flex-col gap-2">
              <span id={id("category-label")} className="text-sm font-medium">
                Category
              </span>
              <div role="group" aria-labelledby={id("category-label")} className="flex flex-wrap gap-1.5">
                {chips.map((category) => (
                  <Chip
                    key={category.id}
                    selected={values.categoryId === category.id}
                    onClick={() => chooseCategory(category.id)}
                  >
                    <span aria-hidden="true">{category.icon ?? "🏷️"}</span>
                    {category.name}
                  </Chip>
                ))}
                {chips.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No {categoryKind} categories yet.</p>
                ) : null}
                <NewCategoryChip
                  kind={categoryKind}
                  onCreated={(id) => patch({ categoryId: id, subcategoryId: "" }, ["categoryId", "subcategoryId"])}
                />
              </div>
              {subChips.length > 0 || values.categoryId ? (
                <div role="group" aria-label="Subcategory" className="flex flex-wrap gap-1.5 border-l-2 pl-3">
                  {subChips.map((sub) => (
                    <Chip
                      key={sub.id}
                      size="sm"
                      selected={values.subcategoryId === sub.id}
                      onClick={() => {
                        patch({ subcategoryId: values.subcategoryId === sub.id ? "" : sub.id }, ["subcategoryId"]);
                        amountRef.current?.focus();
                      }}
                    >
                      {sub.name}
                    </Chip>
                  ))}
                  {values.categoryId ? (
                    <NewCategoryChip
                      kind={categoryKind}
                      parentId={values.categoryId}
                      size="sm"
                      onCreated={(id) => patch({ subcategoryId: id }, ["subcategoryId"])}
                    />
                  ) : null}
                </div>
              ) : null}
              <FieldError id={id("category-error")} message={errors.categoryId ?? errors.subcategoryId} />
              {budgetHint ? (
                <p role="status" className={cn("text-xs text-muted-foreground", BUDGET_PCT_TEXT[budgetHint.level])}>
                  {budgetHint.text}
                </p>
              ) : null}
            </div>
          )}

          <div className={cn("grid gap-3", isTransfer && "sm:grid-cols-2", isAdjustment && "hidden")}>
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
            <label htmlFor={id("date")} className="text-sm font-medium">
              Date
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <DatePicker
                id={id("date")}
                name="occurredOn"
                value={values.occurredOn}
                onValueChange={(value) => patch({ occurredOn: value }, ["occurredOn", "occurredTime"])}
                min={earliest}
                max={today}
                className="w-44"
                aria-invalid={errors.occurredOn ? true : undefined}
                aria-describedby={errors.occurredOn ? id("date-error") : undefined}
              />
              <Chip size="sm" selected={values.occurredOn === today} onClick={() => patch({ occurredOn: today }, ["occurredOn", "occurredTime"])}>
                Today
              </Chip>
              <Chip
                size="sm"
                selected={values.occurredOn === yesterdayOf(today)}
                onClick={() => patch({ occurredOn: yesterdayOf(today) }, ["occurredOn", "occurredTime"])}
              >
                Yesterday
              </Chip>
            </div>
            <FieldError id={id("date-error")} message={errors.occurredOn} />
            {dateHint ? <p className="text-xs text-amber-700 dark:text-amber-400">{dateHint}</p> : null}
            {impact ? (
              <p role="status" className="text-xs text-amber-700 dark:text-amber-400">
                {impactMessage(impact)}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("time")} className="text-sm font-medium">
              Time <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <TimePicker
                id={id("time")}
                value={occurredTime}
                onValueChange={changeTime}
                max={values.occurredOn === today ? currentTimeOfDay() : undefined}
                className="w-44"
                aria-invalid={errors.occurredTime ? true : undefined}
                aria-describedby={errors.occurredTime ? id("time-error") : undefined}
              />
              {occurredTime ? (
                <Chip size="sm" aria-label="Clear time" onClick={() => changeTime("")}>
                  Clear
                </Chip>
              ) : null}
            </div>
            <FieldError id={id("time-error")} message={errors.occurredTime} />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor={id("description")} className="text-sm font-medium">
              {isAdjustment ? "Note" : "Description"}{" "}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Input
              id={id("description")}
              autoComplete="off"
              maxLength={FINANCE_LIMITS.maxDescription + 20}
              value={values.description}
              onChange={(event) => patch({ description: event.target.value }, ["description"])}
              onFocus={() => setDescriptionFocused(true)}
              onBlur={() => setDescriptionFocused(false)}
              aria-invalid={errors.description ? true : undefined}
              aria-describedby={errors.description ? id("description-error") : undefined}
            />
            {suggestions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5" aria-label="Earlier descriptions">
                {suggestions.map((text) => (
                  // mouseDown keeps the input focused, so the chips don't vanish before the click lands.
                  <Chip
                    key={text}
                    size="sm"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => patch({ description: text }, ["description"])}
                  >
                    {text}
                  </Chip>
                ))}
              </div>
            ) : null}
            <FieldError id={id("description-error")} message={errors.description} />
          </div>

          {original?.imported ? (
            <p className="text-xs text-muted-foreground">
              Imported from your spreadsheet. Saving changes keeps it in its import but a re-import won&apos;t match it
              any more.
            </p>
          ) : null}

          <div role="status" aria-live="polite" className="sr-only">
            {Object.keys(errors).length > 0 ? "Some fields need fixing." : ""}
          </div>
        </div>
      </ScrollArea>

      <div className="flex flex-col-reverse gap-2 border-t bg-muted/50 p-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:flex-row sm:items-center sm:justify-end md:pb-4">
        {original ? (
          <div className="flex items-center gap-2 sm:mr-auto">
            {confirmingDelete ? (
              <>
                <span className="text-sm">Delete this transaction?</span>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={deleting}
                  onClick={async () => {
                    const gone = await remove([
                      { id: original.id, label: original.label, amountMinor: original.amountMinor },
                    ]);
                    if (gone) onSaved(false);
                    else setConfirmingDelete(false);
                  }}
                >
                  {deleting ? "Deleting…" : "Delete"}
                </Button>
                <Button type="button" variant="ghost" size="sm" disabled={deleting} onClick={() => setConfirmingDelete(false)}>
                  Keep
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:text-destructive"
                disabled={submitting}
                onClick={() => setConfirmingDelete(true)}
              >
                <Trash2 />
                Delete
              </Button>
            )}
          </div>
        ) : null}
        <Button type="button" variant="ghost" onClick={onCancel} disabled={submitting || deleting}>
          Cancel
        </Button>
        {editing ? null : (
          <Button type="button" variant="outline" disabled={submitting} onClick={() => submit(true)}>
            <Plus />
            Save &amp; add another
          </Button>
        )}
        <Button type="submit" disabled={submitting || deleting}>
          {submitting ? "Saving…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

export function Chip({
  selected,
  size = "md",
  className,
  ...props
}: React.ComponentProps<"button"> & { selected?: boolean; size?: "sm" | "md" }) {
  return (
    <button
      type="button"
      aria-pressed={selected === undefined ? undefined : selected}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border text-sm transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        size === "md" ? "px-3 py-1.5" : "px-2.5 py-1 text-xs",
        selected
          ? "border-primary bg-primary text-primary-foreground"
          : "border-input bg-transparent hover:bg-accent hover:text-accent-foreground",
        className,
      )}
      {...props}
    />
  );
}

export function AccountSelect({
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
    <div className="flex min-w-0 flex-col gap-1.5">
      <span id={`${id}-label`} className="text-sm font-medium">
        {label}
      </span>
      <Select items={items} value={value || null} onValueChange={(next) => onChange(next ?? "")}>
        <SelectTrigger
          id={id}
          aria-labelledby={`${id}-label`}
          aria-invalid={error ? true : undefined}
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
