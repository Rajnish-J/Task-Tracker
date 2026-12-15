"use client";

import * as React from "react";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import {
  blankRuleValues,
  RuleForm,
  type RuleFormValues,
  type RuleOriginal,
} from "@/components/finance/recurring/rule-form";
import { useTransactionDialog } from "@/components/finance/transaction-dialog-provider";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { minorToInput } from "@/lib/finance/transaction-form";
import type { RecurringRuleView } from "@/lib/finance/recurring-queries";

// Owns the one rule dialog of the finance module (spec 9): "+ New rule" and
// "Edit" on the Recurring page, "Make recurring" on a transaction row and
// "Create rule" on a suggestion all open it through this context. Mounted once
// in the shell, so two can never stack, and it unmounts once its close
// animation ends.

export type RulePrefill = Partial<RuleFormValues>;

type DialogContent = { title: string; initial: RuleFormValues; original?: RuleOriginal };

type DialogState = { status: "idle" } | ({ status: "open" | "closing"; key: string } & DialogContent);

type RuleDialogContextValue = {
  openCreate: (prefill?: RulePrefill) => void;
  openEdit: (rule: RecurringRuleView) => void;
};

const RuleDialogContext = React.createContext<RuleDialogContextValue | null>(null);

export function RuleDialogProvider({ children }: { children: React.ReactNode }) {
  const { today } = useFinanceShell();
  const { data } = useTransactionDialog();
  const [state, setState] = React.useState<DialogState>({ status: "idle" });
  const returnFocus = React.useRef<HTMLElement | null>(null);
  const counter = React.useRef(0);
  const isMobile = useIsMobile();
  const idPrefix = React.useId();

  const open = React.useCallback((next: DialogContent) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setState((current) => {
      if (current.status !== "idle") return current;
      counter.current += 1;
      return { status: "open", key: `rule-${counter.current}`, ...next };
    });
  }, []);

  const openCreate = React.useCallback(
    (prefill: RulePrefill = {}) => {
      const blank = blankRuleValues(data, today);
      const accountOpen = data.accounts.some((a) => a.id === prefill.accountId && !a.archived);
      open({
        title: "New recurring item",
        initial: { ...blank, ...prefill, accountId: accountOpen ? prefill.accountId! : blank.accountId },
      });
    },
    [data, today, open],
  );

  const openEdit = React.useCallback(
    (rule: RecurringRuleView) =>
      open({
        title: "Edit recurring item",
        original: {
          id: rule.id,
          accountId: rule.accountId,
          toAccountId: rule.toAccountId,
          categoryId: rule.categoryId,
          subcategoryId: rule.subcategoryId,
        },
        initial: {
          kind: rule.kind,
          amount: minorToInput(rule.amountMinor),
          accountId: rule.accountId,
          toAccountId: rule.toAccountId ?? "",
          categoryId: rule.categoryId ?? "",
          subcategoryId: rule.subcategoryId ?? "",
          description: rule.description ?? "",
          dayOfMonth: String(rule.dayOfMonth),
          startMonth: rule.startMonth.slice(0, 7),
          endMonth: rule.endMonth ? rule.endMonth.slice(0, 7) : "",
          mode: rule.mode === "auto" ? "auto" : "confirm",
        },
      }),
    [open],
  );

  const onOpenChange = React.useCallback((next: boolean) => {
    if (next) return;
    setState((current) => (current.status === "open" ? { ...current, status: "closing" } : current));
  }, []);

  const onOpenChangeComplete = React.useCallback((next: boolean) => {
    if (next) return;
    setState({ status: "idle" });
    const element = returnFocus.current;
    returnFocus.current = null;
    if (element?.isConnected) requestAnimationFrame(() => element.focus());
  }, []);

  const value = React.useMemo(() => ({ openCreate, openEdit }), [openCreate, openEdit]);
  const description = "A monthly template: what it is, which day, and whether you confirm each one.";

  const form =
    state.status === "idle" ? null : (
      <RuleForm
        key={state.key}
        data={data}
        initialValues={state.initial}
        original={state.original}
        idPrefix={idPrefix}
        onSaved={() => onOpenChange(false)}
        onCancel={() => onOpenChange(false)}
      />
    );

  return (
    <RuleDialogContext.Provider value={value}>
      {children}
      {state.status === "idle" ? null : isMobile ? (
        <Sheet open={state.status === "open"} onOpenChange={onOpenChange} onOpenChangeComplete={onOpenChangeComplete}>
          <SheetContent side="bottom" className="max-h-[92svh] gap-0 rounded-t-2xl p-0">
            <SheetHeader className="pb-3">
              <SheetTitle>{state.title}</SheetTitle>
              <SheetDescription className="sr-only">{description}</SheetDescription>
            </SheetHeader>
            {form}
          </SheetContent>
        </Sheet>
      ) : (
        <Dialog open={state.status === "open"} onOpenChange={onOpenChange} onOpenChangeComplete={onOpenChangeComplete}>
          <DialogContent className="gap-0 p-0 sm:max-w-lg">
            <DialogHeader className="p-4 pb-3 pr-12">
              <DialogTitle>{state.title}</DialogTitle>
              <DialogDescription className="sr-only">{description}</DialogDescription>
            </DialogHeader>
            {form}
          </DialogContent>
        </Dialog>
      )}
    </RuleDialogContext.Provider>
  );
}

export function useRuleDialog(): RuleDialogContextValue {
  const value = React.useContext(RuleDialogContext);
  if (!value) throw new Error("useRuleDialog must be used inside RuleDialogProvider");
  return value;
}
