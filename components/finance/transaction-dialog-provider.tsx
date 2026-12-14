"use client";

import * as React from "react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { useFinanceMonth } from "@/components/finance/use-finance-nav-href";
import { TransactionDialog } from "@/components/finance/transaction-dialog";
import { initialAddValues, type TransactionFormValues } from "@/components/finance/transaction-form";
import { defaultOccurredOn, type TransactionFormData } from "@/lib/finance/transaction-form";

// Owns the one add / edit dialog of the finance module (spec 5). Every "+ Add"
// calls openAdd(); the dialog is mounted once for the whole shell, so two can
// never stack, and it unmounts once its close animation ends, handing focus
// back to the button that opened it.

export type AddPrefill = Partial<TransactionFormValues>;

type DialogState =
  | { status: "idle" }
  | {
      status: "open" | "closing";
      mode: "add";
      initial: TransactionFormValues;
      key: string;
    };

type TransactionDialogContextValue = {
  // True while the dialog is open.
  isOpen: boolean;
  openAdd: (prefill?: AddPrefill) => void;
};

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

  const openAdd = React.useCallback(
    (prefill: AddPrefill = {}) => {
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
          initial: initialAddValues(data, defaultOccurredOn(today, month), prefill),
        };
      });
    },
    [data, today, month],
  );

  const onOpenChange = React.useCallback((open: boolean) => {
    if (open) return;
    setState((current) => (current.status === "open" ? { ...current, status: "closing" } : current));
  }, []);

  const onOpenChangeComplete = React.useCallback((open: boolean) => {
    if (open) return;
    setState({ status: "idle" });
    const element = returnFocus.current;
    returnFocus.current = null;
    if (element?.isConnected) requestAnimationFrame(() => element.focus());
  }, []);

  const value = React.useMemo(() => ({ isOpen: state.status === "open", openAdd }), [state.status, openAdd]);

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
