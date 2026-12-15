"use client";

import { ChevronDown, Plus } from "lucide-react";

import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ENTRY_KINDS, type EntryKind } from "@/lib/finance/transaction-form";

const KIND_LABELS: Record<EntryKind, string> = { expense: "Expense", income: "Income", transfer: "Transfer" };
const KIND_SHORTCUTS: Partial<Record<EntryKind, string>> = { expense: "N", income: "I" };

// The header's global "+ Add" (spec 5 FT-TXN-03): a primary split button.
// The main part opens the add dialog on the last used tab, the chevron's menu
// picks Expense, Income or Transfer. On phones it is a floating action above
// the dock that opens the dialog directly (the tabs are inside).
export function FinanceAddButton() {
  const { openAdd } = useTransactionDialog();

  return (
    <>
      <div className="hidden items-center md:flex">
        <Button type="button" size="lg" className="rounded-l-full rounded-r-none px-4" onClick={() => openAdd()}>
          <Plus />
          Add
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Choose what to add"
            className="inline-flex h-9 cursor-pointer items-center rounded-r-full border-l border-primary-foreground/25 bg-primary px-2.5 text-primary-foreground outline-none transition-all hover:bg-primary/80 focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <ChevronDown className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {ENTRY_KINDS.map((kind) => (
              <DropdownMenuItem key={kind} onClick={() => openAdd({ kind })}>
                {KIND_LABELS[kind]}
                {KIND_SHORTCUTS[kind] ? <DropdownMenuShortcut>{KIND_SHORTCUTS[kind]}</DropdownMenuShortcut> : null}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Button
        type="button"
        size="icon-lg"
        aria-label="Add transaction"
        onClick={() => openAdd()}
        className="fixed right-4 bottom-[calc(var(--dock-clearance)+0.25rem)] z-30 size-14 rounded-full shadow-lg md:hidden print:hidden"
      >
        <Plus className="size-6" />
      </Button>
    </>
  );
}
