"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { createCategoryInline } from "@/app/finance-actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { CategoryKind } from "@/lib/finance/constants";
import {
  mappingKeyId,
  type AccountRef,
  type CategoryRef,
  type MappingChoice,
  type MappingKeyUsage,
  type MappingOrigin,
} from "@/lib/finance/import/mapping";
import { CREATE_ACCOUNT } from "@/lib/finance/import/decisions";
import { formatMoney } from "@/lib/finance/money";

// Step 3 of the import wizard (spec 12 FT-IMPORT-04). Controlled: the wizard
// owns the choices and the category list, this renders them and reports edits.

export type CategoryMappingRow = {
  usage: MappingKeyUsage;
  origin: MappingOrigin;
  choice: MappingChoice | null;
};

export type AccountMappingRow = {
  source: string;
  count: number;
  // An existing account's id, "create" to make one named like the source, or null.
  target: string | null;
  origin: "name" | "alias" | "unmapped";
};

const ORIGIN_LABEL: Record<MappingOrigin, string> = {
  saved: "Saved",
  default: "Suggested",
  name: "Name match",
  checkpoint: "Balance check",
  unmapped: "Needs a category",
};

const targetValue = (choice: MappingChoice | null): string =>
  choice === null ? "" : choice.subcategoryId ? `${choice.categoryId}|${choice.subcategoryId}` : choice.categoryId;

function parseTarget(value: string): MappingChoice {
  const [categoryId, subcategoryId] = value.split("|");
  return { categoryId, subcategoryId: subcategoryId ?? null };
}

export function MappingStep({
  rows,
  accounts,
  categories,
  accountOptions,
  onChoose,
  onChooseAccount,
  onCategoryCreated,
}: {
  rows: readonly CategoryMappingRow[];
  accounts: readonly AccountMappingRow[];
  categories: readonly CategoryRef[];
  accountOptions: readonly AccountRef[];
  onChoose: (keyId: string, choice: MappingChoice) => void;
  onChooseAccount: (source: string, target: string) => void;
  onCategoryCreated: (category: CategoryRef) => void;
}) {
  const unresolved = rows.filter((r) => r.origin !== "checkpoint" && r.choice === null).length;
  const unresolvedAccounts = accounts.filter((a) => a.target === null).length;

  return (
    <div className="space-y-6">
      <section aria-labelledby="map-categories">
        <div className="mb-2 flex items-baseline justify-between gap-3">
          <h3 id="map-categories" className="font-semibold">
            Categories
          </h3>
          <p className={unresolved > 0 ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
            {unresolved > 0 ? `${unresolved} to choose` : "All mapped"}
          </p>
        </div>
        <ScrollArea className="max-h-[50vh] rounded-lg border">
          <ul className="divide-y">
            {rows.map((row) => (
              <CategoryRow
                key={mappingKeyId(row.usage.key)}
                row={row}
                categories={categories}
                onChoose={onChoose}
                onCategoryCreated={onCategoryCreated}
              />
            ))}
          </ul>
        </ScrollArea>
      </section>

      {accounts.length > 0 && (
        <section aria-labelledby="map-accounts">
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h3 id="map-accounts" className="font-semibold">
              Accounts
            </h3>
            {unresolvedAccounts > 0 && <p className="text-sm text-destructive">{unresolvedAccounts} to choose</p>}
          </div>
          <ul className="divide-y rounded-lg border">
            {accounts.map((account) => (
              <li key={account.source} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{account.source}</p>
                  <p className="text-xs text-muted-foreground">{account.count} rows</p>
                </div>
                <Select value={account.target ?? ""} onValueChange={(value) => onChooseAccount(account.source, String(value))}>
                  <SelectTrigger aria-label={`Account for ${account.source}`} className="h-9 w-56">
                    <SelectValue placeholder="Choose an account" />
                  </SelectTrigger>
                  <SelectContent>
                    {accountOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={CREATE_ACCOUNT}>Create account &ldquo;{account.source}&rdquo;</SelectItem>
                  </SelectContent>
                </Select>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function CategoryRow({
  row,
  categories,
  onChoose,
  onCategoryCreated,
}: {
  row: CategoryMappingRow;
  categories: readonly CategoryRef[];
  onChoose: (keyId: string, choice: MappingChoice) => void;
  onCategoryCreated: (category: CategoryRef) => void;
}) {
  const { usage, origin, choice } = row;
  const keyId = mappingKeyId(usage.key);
  const kind: CategoryKind = usage.key.kind;
  const [pending, startTransition] = React.useTransition();
  const tops = categories.filter((c) => c.kind === kind && c.parentId === null);
  const isCheckpoint = origin === "checkpoint";

  function create() {
    startTransition(async () => {
      const name = usage.categoryLabel.replace(/^[^\p{L}\p{N}]+/u, "").trim() || usage.categoryLabel;
      const result = await createCategoryInline({ kind, parentId: null, name });
      if (!result.ok) {
        toast.error(result.fieldErrors.name ?? result.message);
        return;
      }
      onCategoryCreated({ id: result.data.id, kind, parentId: null, name });
      onChoose(keyId, { categoryId: result.data.id, subcategoryId: null });
    });
  }

  return (
    <li className={`flex flex-wrap items-center gap-3 p-3 ${!isCheckpoint && choice === null ? "bg-destructive/5" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">
          {usage.categoryLabel || "(no category)"}
          {usage.subcategoryLabel ? <span className="text-muted-foreground"> › {usage.subcategoryLabel}</span> : null}
        </p>
        <p className="text-xs text-muted-foreground">
          {kind === "income" ? "Income" : "Expense"} · {usage.count} rows · {formatMoney(usage.totalMinor)}
        </p>
      </div>
      {isCheckpoint ? (
        <Badge variant="secondary">Balance check, no category</Badge>
      ) : (
        <div className="flex items-center gap-2">
          <Badge variant={origin === "unmapped" ? "destructive" : "secondary"}>{ORIGIN_LABEL[origin]}</Badge>
          <Select value={targetValue(choice)} onValueChange={(value) => onChoose(keyId, parseTarget(String(value)))}>
            <SelectTrigger aria-label={`Category for ${usage.categoryLabel}`} className="h-9 w-64">
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {tops.map((top) => (
                <SelectGroup key={top.id}>
                  <SelectItem value={top.id}>{top.name}</SelectItem>
                  {categories
                    .filter((c) => c.parentId === top.id)
                    .map((sub) => (
                      <SelectItem key={sub.id} value={`${top.id}|${sub.id}`}>
                        <span className="pl-3 text-muted-foreground">{top.name} ›</span> {sub.name}
                      </SelectItem>
                    ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
          <Button type="button" variant="outline" size="sm" disabled={pending} onClick={create}>
            <Plus className="size-3.5" aria-hidden="true" />
            Create
          </Button>
        </div>
      )}
    </li>
  );
}
