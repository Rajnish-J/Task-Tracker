"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { ArrowLeft, FileSpreadsheet, Plus, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { completeFinanceSetup } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACCOUNT_TYPE_LABELS, ACCOUNT_TYPE_VALUES, FINANCE_LIMITS, type CategoryKind } from "@/lib/finance/constants";
import { SETUP_MAX_ACCOUNTS } from "@/lib/finance/schemas";
import { cn } from "@/lib/utils";

export type SetupCategoryPreview = {
  key: string;
  kind: CategoryKind;
  name: string;
  icon: string;
  subcategories: string[];
};

type Row = { id: number; name: string; type: string; openingBalance: string; openingDate: string };

type Step = "start" | "accounts" | "categories";

const TYPE_ITEMS = ACCOUNT_TYPE_VALUES.map((value) => ({ value, label: ACCOUNT_TYPE_LABELS[value] }));

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

// First-run setup (spec 11 FT-SET-01): how to start → accounts → categories.
// Everything it creates stays editable afterwards.
export function SetupWizard({ today, categories }: { today: string; categories: SetupCategoryPreview[] }) {
  const router = useRouter();
  const firstOfMonth = `${today.slice(0, 7)}-01`;
  const nextId = React.useRef(3);
  const [step, setStep] = React.useState<Step>("start");
  const [rows, setRows] = React.useState<Row[]>([
    { id: 1, name: "Bank", type: "bank", openingBalance: "", openingDate: firstOfMonth },
    { id: 2, name: "Cash", type: "cash", openingBalance: "", openingDate: firstOfMonth },
  ]);
  const [defaultId, setDefaultId] = React.useState(1);
  const [dropped, setDropped] = React.useState<ReadonlySet<string>>(new Set());
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, startSubmit] = React.useTransition();

  function updateRow(id: number, patch: Partial<Row>) {
    setRows((current) => current.map((row) => (row.id === id ? { ...row, ...patch } : row)));
    setError(null);
  }

  function removeRow(id: number) {
    setRows((current) => current.filter((row) => row.id !== id));
    setDefaultId((current) => (current === id ? (rows.find((row) => row.id !== id)?.id ?? 0) : current));
  }

  function toggleCategory(key: string, keep: boolean) {
    setDropped((current) => {
      const next = new Set(current);
      if (keep) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function accountsNext() {
    if (rows.length === 0) return setError("Add at least one account.");
    if (rows.some((row) => row.name.trim() === "")) return setError("Give every account a name.");
    setError(null);
    setStep("categories");
  }

  function submit(mode: "fresh" | "import") {
    startSubmit(async () => {
      const result = await completeFinanceSetup({
        mode,
        accounts: rows.map((row) => ({
          name: row.name,
          type: row.type,
          openingBalance: row.openingBalance,
          openingDate: row.openingDate,
        })),
        defaultIndex: Math.max(
          0,
          rows.findIndex((row) => row.id === defaultId),
        ),
        categoryKeys: categories.filter((category) => !dropped.has(category.key)).map((category) => category.key),
      });
      if (!result.ok) {
        const detail = Object.values(result.fieldErrors)[0];
        setError(detail ?? result.message);
        if (mode === "fresh") setStep("accounts");
        return;
      }
      toast.success("You're all set");
      router.replace(mode === "import" ? "/finance/import" : "/finance");
      router.refresh();
    });
  }

  if (step === "start") {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={submitting}
          onClick={() => submit("import")}
          className="group cursor-pointer rounded-2xl border bg-card/70 p-5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        >
          <FileSpreadsheet className="mb-3 size-6 text-emerald-600" />
          <p className="font-semibold">Import from Excel</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Best if you already track in a spreadsheet. We add the default categories and a Bank account, then take you
            to the importer.
          </p>
          <span className="mt-3 inline-block rounded-full bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            Recommended with history
          </span>
        </button>
        <button
          type="button"
          disabled={submitting}
          onClick={() => setStep("accounts")}
          className="cursor-pointer rounded-2xl border bg-card/70 p-5 text-left outline-none transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        >
          <Sparkles className="mb-3 size-6 text-amber-600" />
          <p className="font-semibold">Start fresh</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Set up your accounts and opening balances, pick your categories, and start adding transactions.
          </p>
        </button>
        {error ? <FieldError message={error} /> : null}
      </div>
    );
  }

  if (step === "accounts") {
    return (
      <Card className="bg-card/70 backdrop-blur">
        <CardContent className="space-y-5 py-6">
          <div>
            <h2 className="text-lg font-semibold">Your accounts</h2>
            <p className="text-sm text-muted-foreground">
              Enter what each one holds today. A balance can be zero or negative (an overdrawn card).
            </p>
          </div>
          <div className="space-y-3">
            {rows.map((row) => (
              <div key={row.id} className="grid gap-2 rounded-xl border p-3 sm:grid-cols-[1fr_8rem_9rem_11rem_auto] sm:items-end">
                <label className="space-y-1 text-sm font-medium">
                  Name
                  <Input
                    value={row.name}
                    maxLength={FINANCE_LIMITS.maxNameLength}
                    autoComplete="off"
                    onChange={(event) => updateRow(row.id, { name: event.target.value })}
                  />
                </label>
                <div className="space-y-1 text-sm font-medium">
                  Type
                  <Select
                    items={TYPE_ITEMS}
                    value={row.type}
                    onValueChange={(next) => updateRow(row.id, { type: next ?? "bank" })}
                  >
                    <SelectTrigger aria-label={`Type of ${row.name || "account"}`} className="h-9 w-full">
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
                </div>
                <label className="space-y-1 text-sm font-medium">
                  Opening balance
                  <Input
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="₹0"
                    value={row.openingBalance}
                    onChange={(event) => updateRow(row.id, { openingBalance: event.target.value })}
                  />
                </label>
                <div className="space-y-1 text-sm font-medium">
                  As of
                  <DatePicker
                    name={`as-of-${row.id}`}
                    value={row.openingDate}
                    onValueChange={(next) => updateRow(row.id, { openingDate: next || firstOfMonth })}
                    captionLayout="dropdown"
                  />
                </div>
                <div className="flex items-center gap-1 sm:pb-0.5">
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="radio"
                      name="default-account"
                      checked={defaultId === row.id}
                      onChange={() => setDefaultId(row.id)}
                    />
                    Default
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove ${row.name || "account"}`}
                    disabled={rows.length === 1}
                    onClick={() => removeRow(row.id)}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={rows.length >= SETUP_MAX_ACCOUNTS}
            onClick={() => {
              const id = nextId.current++;
              setRows((current) => [
                ...current,
                { id, name: "", type: "bank", openingBalance: "", openingDate: firstOfMonth },
              ]);
            }}
          >
            <Plus className="size-4" /> Add account
          </Button>
          <FieldError message={error ?? undefined} />
          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setStep("start")}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button type="button" onClick={accountsNext}>
              Next
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const kept = categories.filter((category) => !dropped.has(category.key)).length;
  return (
    <Card className="bg-card/70 backdrop-blur">
      <CardContent className="space-y-5 py-6">
        <div>
          <h2 className="text-lg font-semibold">Your categories</h2>
          <p className="text-sm text-muted-foreground">
            Untick any you don&apos;t want. You can rename, add, merge or remove them later in Settings.
          </p>
        </div>
        {(["expense", "income"] as const).map((kind) => (
          <div key={kind} className="space-y-2">
            <h3 className="text-sm font-medium capitalize text-muted-foreground">{kind}</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories
                .filter((category) => category.kind === kind)
                .map((category) => {
                  const keep = !dropped.has(category.key);
                  return (
                    <label
                      key={category.key}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors",
                        keep ? "bg-background" : "bg-muted/40 opacity-60",
                      )}
                    >
                      <Checkbox
                        checked={keep}
                        onCheckedChange={(next) => toggleCategory(category.key, next === true)}
                        className="mt-0.5"
                      />
                      <span className="min-w-0 text-sm">
                        <span className="font-medium">
                          {category.icon} {category.name}
                        </span>
                        {category.subcategories.length > 0 ? (
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            {category.subcategories.join(" · ")}
                          </span>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>
        ))}
        <FieldError message={error ?? undefined} />
        <div className="flex justify-between gap-2">
          <Button type="button" variant="ghost" onClick={() => setStep("accounts")}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button type="button" disabled={submitting} onClick={() => submit("fresh")}>
            {submitting ? "Setting up…" : `Finish setup (${kept} categories)`}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
