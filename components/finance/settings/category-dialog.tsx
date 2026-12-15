"use client";

import * as React from "react";
import { toast } from "sonner";

import { createCategory, updateCategory } from "@/app/finance-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ACCOUNT_COLORS } from "@/lib/finance/accounts";
import { CATEGORY_KIND_LABELS, FINANCE_LIMITS, type CategoryKind } from "@/lib/finance/constants";
import { cn } from "@/lib/utils";

// A starter set for the emoji picker; the field also takes any emoji typed or
// pasted from the system picker.
const CATEGORY_EMOJIS = [
  "🍜", "🛒", "🚖", "🏋️", "🧘", "🧾", "🧥", "💄", "👬", "✈️", "🖱️", "🏢",
  "📙", "🎁", "📦", "💰", "🏅", "🤑", "💵", "🔁", "➕", "🏠", "⚡", "📱",
  "🎬", "🎮", "🍺", "☕", "🐶", "💊", "🚗", "⛽", "🎓", "💼", "🧴", "🎂",
] as const;

export type CategoryDialogTarget =
  | { mode: "create"; kind: CategoryKind; parent: { id: string; name: string } | null }
  | { mode: "edit"; id: string; kind: CategoryKind; name: string; icon: string | null; color: string | null; isSub: boolean };

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <p className="text-sm text-destructive">{message}</p>;
}

// Create or edit a category or subcategory (spec 11 FT-SET-03). Mounted while
// wanted and closed through onOpenChange(false).
export function CategoryDialog({
  target,
  onOpenChange,
}: {
  target: CategoryDialogTarget;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = React.useState(true);
  const [name, setName] = React.useState(target.mode === "edit" ? target.name : "");
  const [icon, setIcon] = React.useState(target.mode === "edit" ? (target.icon ?? "") : "");
  const [color, setColor] = React.useState(target.mode === "edit" ? (target.color ?? "") : "");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [submitting, startSubmit] = React.useTransition();
  const ids = React.useId();

  const isSub = target.mode === "edit" ? target.isSub : target.parent !== null;
  const noun = isSub ? "subcategory" : "category";

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) onOpenChange(false);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startSubmit(async () => {
      const look = { icon: icon || null, color: color || null };
      const result =
        target.mode === "edit"
          ? await updateCategory({ id: target.id, name, ...look })
          : await createCategory({ kind: target.kind, parentId: target.parent?.id ?? null, name, ...look });
      if (!result.ok) {
        setErrors(result.fieldErrors);
        if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
        return;
      }
      toast.success(target.mode === "edit" ? `${name.trim()} updated` : `${name.trim()} added`);
      handleOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target.mode === "edit" ? `Edit ${target.name}` : isSub ? `Add subcategory to ${target.parent?.name}` : `Add ${CATEGORY_KIND_LABELS[target.kind].toLowerCase()} category`}
          </DialogTitle>
          <DialogDescription>
            {target.mode === "edit"
              ? "Renaming updates every page right away. Past transactions keep their category."
              : `A ${noun} for ${CATEGORY_KIND_LABELS[target.kind].toLowerCase()}s.`}
          </DialogDescription>
        </DialogHeader>
        <ScrollArea className="-mx-1" viewportClassName="max-h-[65svh]">
          <form onSubmit={submit} className="space-y-4 px-1" noValidate>
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor={`${ids}-name`}>
                Name
              </label>
              <Input
                id={`${ids}-name`}
                value={name}
                maxLength={FINANCE_LIMITS.maxNameLength}
                autoComplete="off"
                autoFocus
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((current) => {
                    const next = { ...current };
                    delete next.name;
                    return next;
                  });
                }}
                aria-invalid={Boolean(errors.name)}
              />
              <FieldError message={errors.name ?? errors.parentId ?? errors.kind} />
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">
                Emoji <span className="font-normal text-muted-foreground">(optional)</span>
              </legend>
              <Input
                value={icon}
                maxLength={16}
                autoComplete="off"
                placeholder="Type or paste an emoji"
                aria-label="Emoji"
                className="w-48"
                onChange={(event) => setIcon(event.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {CATEGORY_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-pressed={icon === emoji}
                    aria-label={`Emoji ${emoji}`}
                    onClick={() => setIcon(icon === emoji ? "" : emoji)}
                    className={cn(
                      "flex size-9 cursor-pointer items-center justify-center rounded-lg border text-lg outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                      icon === emoji && "border-primary bg-primary/10",
                    )}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <FieldError message={errors.icon} />
            </fieldset>

            <fieldset className="space-y-1.5">
              <legend className="text-sm font-medium">
                Colour <span className="font-normal text-muted-foreground">(optional)</span>
              </legend>
              <div className="flex flex-wrap gap-2">
                {ACCOUNT_COLORS.map((swatch) => (
                  <button
                    key={swatch}
                    type="button"
                    aria-pressed={color === swatch}
                    aria-label={`Colour ${swatch}`}
                    onClick={() => setColor(color === swatch ? "" : swatch)}
                    className={cn(
                      "size-7 cursor-pointer rounded-full border-2 border-transparent outline-none ring-offset-2 ring-offset-background focus-visible:ring-2 focus-visible:ring-ring",
                      color === swatch && "ring-2 ring-foreground",
                    )}
                    style={{ backgroundColor: swatch }}
                  />
                ))}
              </div>
              <FieldError message={errors.color} />
            </fieldset>

            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving…" : target.mode === "edit" ? "Save" : `Add ${noun}`}
              </Button>
            </DialogFooter>
          </form>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
