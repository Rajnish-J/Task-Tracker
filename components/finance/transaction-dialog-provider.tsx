"use client";

import * as React from "react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { isTypingTarget, useFinanceAddParam } from "@/components/finance/use-finance-deep-link";
import { useFinanceMonth } from "@/components/finance/use-finance-nav-href";
import { TransactionDialog } from "@/components/finance/transaction-dialog";
import {
  initialAddValues,
  type TransactionFormValues,
  type TransactionOriginal,
} from "@/components/finance/transaction-form";
import { defaultOccurredOn, minorToInput, type TransactionFormData } from "@/lib/finance/transaction-form";
import type { TransactionRow } from "@/lib/finance/transaction-queries";
import { rowLabel } from "@/components/finance/transaction-row-parts";

// Owns the one add / edit dialog of the finance module (spec 5). Every "+ Add"
// calls openAdd(); the dialog is mounted once for the whole shell, so two can
// never stack, and it unmounts once its close animation ends, handing focus
// back to the button that opened it.

export type AddPrefill = Partial<TransactionFormValues>;

type DialogState =
  | { status: "idle" }
  | {
      status: "open" | "closing";
      mode: "add" | "edit";
      initial: TransactionFormValues;
      // Set when editing: the row as stored.
      original?: TransactionOriginal;
      key: string;
      // Opened from ?add=, so closing removes the param.
      fromLink: boolean;
    };

type TransactionDialogContextValue = {
  // True while the dialog is open.
  isOpen: boolean;
  openAdd: (prefill?: AddPrefill) => void;
  // Edit any row: its fields prefilled, with a Delete button.
  openEdit: (row: TransactionRow) => void;
  // The accounts and categories the dialog offers, for other pickers.
  data: TransactionFormData;
};

// A modal that is already open (any dialog, sheet or menu) owns the keyboard.
function anotherLayerIsOpen(): boolean {
  return document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]') !== null;
}

const TransactionDialogContext = React.createContext<TransactionDialogContextValue | null>(null);

// Ignore a second open this soon after the last one (a double click).
const REOPEN_GUARD_MS = 400;

export function TransactionDialogProvider({
  data,
  children,
}: {
  data: TransactionFormData;
  children: React.ReactNode;
}) {
  const { today } = useFinanceShell();
  const { month } = useFinanceMonth();
  const [state, setState] = React.useState<DialogState>({ status: "idle" });
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const lastOpenAt = React.useRef(0);
  const counter = React.useRef(0);

  const openDialog = React.useCallback(
    (prefill: AddPrefill, fromLink: boolean) => {
      const now = Date.now();
      if (now - lastOpenAt.current < REOPEN_GUARD_MS) return;
      lastOpenAt.current = now;
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setState((current) => {
        if (current.status !== "idle") return current;
        counter.current += 1;
        return {
          status: "open",
          mode: "add",
          key: `add-${counter.current}`,
          fromLink,
          initial: initialAddValues(data, defaultOccurredOn(today, month), prefill),
        };
      });
    },
    [data, today, month],
  );

  const openAdd = React.useCallback((prefill: AddPrefill = {}) => openDialog(prefill, false), [openDialog]);

  const openEdit = React.useCallback((row: TransactionRow) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState((current) => {
      if (current.status !== "idle") return current;
      counter.current += 1;
      return {
        status: "open",
        mode: "edit",
        fromLink: false,
        key: `edit-${row.id}-${counter.current}`,
        original: {
          id: row.id,
          kind: row.kind,
          amountMinor: row.amountMinor,
          occurredOn: row.occurredOn,
          accountId: row.accountId,
          toAccountId: row.toAccountId,
          categoryId: row.categoryId,
          subcategoryId: row.subcategoryId,
          imported: row.imported,
          label: rowLabel(row),
        },
        initial: {
          // An adjustment keeps the placeholder tab; its form hides the tabs.
          kind: row.kind === "income" || row.kind === "transfer" ? row.kind : "expense",
          amount: minorToInput(row.amountMinor),
          categoryId: row.categoryId ?? "",
          subcategoryId: row.subcategoryId ?? "",
          accountId: row.accountId,
          toAccountId: row.toAccountId ?? "",
          occurredOn: row.occurredOn,
          occurredTime: row.occurredTime ?? "",
          description: row.description ?? "",
        },
      };
    });
  }, []);

  // `?add=<kind>&account=&category=&date=` (FT-TXN-03).
  const clearAddParam = useFinanceAddParam(data, (link) =>
    openDialog(
      { kind: link.kind, accountId: link.accountId, categoryId: link.categoryId, occurredOn: link.occurredOn },
      true,
    ),
  );

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (open) return;
      setState((current) => (current.status === "open" ? { ...current, status: "closing" } : current));
      if (state.status === "open" && state.fromLink) clearAddParam();
    },
    [clearAddParam, state],
  );

  // `n` adds an expense and `i` an income, when no field has the focus.
  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      const key = event.key.toLowerCase();
      if (key !== "n" && key !== "i") return;
      if (isTypingTarget(event.target) || anotherLayerIsOpen()) return;
      event.preventDefault();
      openAdd({ kind: key === "n" ? "expense" : "income" });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openAdd]);

  const onOpenChangeComplete = React.useCallback((open: boolean) => {
    if (open) return;
    setState({ status: "idle" });
    const element = returnFocus.current;
    returnFocus.current = null;
    if (element?.isConnected) requestAnimationFrame(() => element.focus());
  }, []);

  const value = React.useMemo(
    () => ({ isOpen: state.status === "open", openAdd, openEdit, data }),
    [state.status, openAdd, openEdit, data],
  );

  return (
    <TransactionDialogContext.Provider value={value}>
      {children}
      {state.status === "idle" ? null : (
        <TransactionDialog
          open={state.status === "open"}
          onOpenChange={onOpenChange}
          onOpenChangeComplete={onOpenChangeComplete}
          mode={state.mode}
          data={data}
          today={today}
          initialValues={state.initial}
          original={state.original}
          formKey={state.key}
        />
      )}
    </TransactionDialogContext.Provider>
  );
}

export function useTransactionDialog(): TransactionDialogContextValue {
  const value = React.useContext(TransactionDialogContext);
  if (!value) throw new Error("useTransactionDialog must be used inside TransactionDialogProvider");
  return value;
}
