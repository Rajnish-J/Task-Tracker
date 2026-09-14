"use client";

import * as React from "react";
import { ChevronDown, Wrench } from "lucide-react";

import type { ToolSelectionView } from "@/components/chat/types";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

// The trace above an assistant turn when auto-select narrowed the tool list:
// what was picked, and why. Live-stream only — see ToolSelectionView.
export function ToolSelectionRow({ selection }: { selection: ToolSelectionView }) {
  const [open, setOpen] = React.useState(false);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-accent/60">
        <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
        <span className="min-w-0 flex-1 truncate font-mono text-xs text-muted-foreground">
          Selected {selection.selected.length} of {selection.total} tools — {selection.reason}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-180",
          )}
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-1 px-1.5 pt-1.5 pb-2">
          {selection.selected.map((tool) => (
            <div key={tool.name} className="flex items-center gap-2 px-1">
              <Wrench className="size-3 shrink-0 text-muted-foreground/70" />
              <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{tool.name}</span>
              <span className="shrink-0 text-[11px] text-muted-foreground">{tool.category}</span>
            </div>
          ))}
          <p className="px-1 pt-1 text-[10px] text-muted-foreground">chosen by index</p>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
