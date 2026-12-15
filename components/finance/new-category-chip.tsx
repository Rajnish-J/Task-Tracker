"use client";

import * as React from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

import { createCategoryInline } from "@/app/finance-actions";
import { Chip } from "@/components/finance/transaction-form";
import { FINANCE_LIMITS, type CategoryKind } from "@/lib/finance/constants";

// "+ New category" in the add dialog (spec 11 FT-SET-03): a chip that turns
// into a one-line name field. Enter creates it (or finds the sibling that
// already has the name) and hands the id back to be selected; Escape cancels.
export function NewCategoryChip({
  kind,
  parentId = null,
  size = "md",
  onCreated,
}: {
  kind: CategoryKind;
  parentId?: string | null;
  size?: "sm" | "md";
  onCreated: (id: string) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [name, setName] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  function cancel() {
    setEditing(false);
    setName("");
  }

  function create() {
    if (name.trim() === "") return cancel();
    startTransition(async () => {
      const result = await createCategoryInline({ kind, parentId, name });
      if (!result.ok) {
        toast.error(result.fieldErrors.name ?? result.message);
        return;
      }
      onCreated(result.data.id);
      cancel();
    });
  }

  if (!editing) {
    return (
      <Chip size={size} onClick={() => setEditing(true)}>
        <Plus className="size-3.5" aria-hidden="true" />
        New {parentId ? "subcategory" : "category"}
      </Chip>
    );
  }

  return (
    <input
      autoFocus
      value={name}
      disabled={pending}
      maxLength={FINANCE_LIMITS.maxNameLength}
      placeholder={parentId ? "Subcategory name" : "Category name"}
      aria-label={parentId ? "New subcategory name" : "New category name"}
      onChange={(event) => setName(event.target.value)}
      onBlur={() => !pending && (name.trim() === "" ? cancel() : create())}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          create();
        } else if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          cancel();
        }
      }}
      className="h-8 w-40 rounded-full border border-input bg-transparent px-3 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    />
  );
}
