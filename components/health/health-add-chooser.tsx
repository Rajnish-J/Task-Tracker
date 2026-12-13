"use client";

import * as React from "react";

import { preloadAddDialog } from "@/components/health/health-add-registry";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { HEALTH_ACCENT_CLASSES, HEALTH_ADD_KINDS, HEALTH_ADD_OPTIONS, type AddKind } from "@/lib/health/metrics";
import { cn } from "@/lib/utils";

// The dashboard's "What are you adding?" step (spec 9 HT-ADD-02). It is the
// first step of the add provider's single dialog: picking an option swaps
// this content for that form, and the form's back arrow brings it back. The
// chooser never opens a form by itself and never appears on a metric page.
//
// Going back from a form drops what was typed in it (the meal composer asks
// first when anything was entered); the chooser always starts neutral.

const COLUMNS = 2;

export function HealthAddChooserDialog({
  open,
  onOpenChange,
  onOpenChangeComplete,
  onChoose,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenChangeComplete: (open: boolean) => void;
  onChoose: (kind: AddKind) => void;
}) {
  const options = React.useRef<(HTMLButtonElement | null)[]>([]);

  // Warm every form while the user decides.
  React.useEffect(() => {
    if (open) for (const kind of HEALTH_ADD_KINDS) preloadAddDialog(kind);
  }, [open]);

  // Arrow keys move between the cards (a 2×2 grid); Enter/Space select.
  function onKeyDown(event: React.KeyboardEvent, index: number) {
    const last = HEALTH_ADD_KINDS.length - 1;
    const moves: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowLeft: index - 1,
      ArrowDown: index + COLUMNS,
      ArrowUp: index - COLUMNS,
      Home: 0,
      End: last,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options.current[Math.min(last, Math.max(0, next))]?.focus();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange} onOpenChangeComplete={onOpenChangeComplete}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>What are you adding?</DialogTitle>
          <DialogDescription>Pick one. You can come back here from the form.</DialogDescription>
        </DialogHeader>
        <div role="group" aria-label="What are you adding?" className="grid grid-cols-2 gap-3">
          {HEALTH_ADD_KINDS.map((kind, index) => {
            const { label, description, icon: Icon, accent } = HEALTH_ADD_OPTIONS[kind];
            const classes = HEALTH_ACCENT_CLASSES[accent];
            return (
              <button
                key={kind}
                ref={(element) => {
                  options.current[index] = element;
                }}
                type="button"
                autoFocus={index === 0}
                onClick={() => onChoose(kind)}
                onKeyDown={(event) => onKeyDown(event, index)}
                className={cn(
                  "flex min-h-28 flex-col items-start gap-2 rounded-xl border bg-card p-3 text-left transition-colors outline-none",
                  "hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50",
                  classes.border,
                )}
              >
                <span className={cn("flex size-9 items-center justify-center rounded-lg", classes.soft)}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-xs leading-snug text-muted-foreground">{description}</span>
              </button>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
