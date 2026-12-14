"use client";

import * as React from "react";

import {
  TransactionForm,
  type TransactionFormValues,
  type TransactionOriginal,
} from "@/components/finance/transaction-form";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import type { TransactionFormData } from "@/lib/finance/transaction-form";

// One component for add and edit: a centred dialog from md up, a bottom sheet
// on phones (above the floating dock, with the footer padded for the home
// indicator). Edit mode (FT-TXN-05) prefills a row and adds a Delete button;
// an adjustment opens the reduced form (amount, date, note).
export function TransactionDialog({
  open,
  onOpenChange,
  onOpenChangeComplete,
  mode,
  data,
  today,
  initialValues,
  original,
  formKey,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete: (open: boolean) => void;
  mode: "add" | "edit";
  data: TransactionFormData;
  today: string;
  initialValues: TransactionFormValues;
  // The row being edited, in edit mode.
  original?: TransactionOriginal;
  // Changes when a different row or prefill is opened, resetting the form.
  formKey: string;
}) {
  const isMobile = useIsMobile();
  const idPrefix = React.useId();
  const title =
    mode === "add" ? "Add transaction" : original?.kind === "adjustment" ? "Edit balance adjustment" : "Edit transaction";
  const description =
    mode === "add" ? "Log an expense, income or transfer." : "Change any detail of this transaction, or delete it.";

  const form = (
    <TransactionForm
      key={formKey}
      data={data}
      today={today}
      initialValues={initialValues}
      original={original}
      idPrefix={idPrefix}
      onSaved={(again) => {
        if (!again) onOpenChange(false);
      }}
      onCancel={() => onOpenChange(false)}
    />
  );

  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange} onOpenChangeComplete={onOpenChangeComplete}>
        <SheetContent side="bottom" className="max-h-[92svh] gap-0 rounded-t-2xl p-0">
          <SheetHeader className="pb-3">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription className="sr-only">{description}</SheetDescription>
          </SheetHeader>
          {form}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} onOpenChangeComplete={onOpenChangeComplete}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="p-4 pb-3 pr-12">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{description}</DialogDescription>
        </DialogHeader>
        {form}
      </DialogContent>
    </Dialog>
  );
}
