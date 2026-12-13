"use client";

import * as React from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// The project board's header actions. From md up everything shows in one row.
// On phones only the primary action (New Task) stays visible; the board
// settings (section, manage/add columns) fold behind an "Options" toggle so
// the header doesn't push the board half a screen down.
export function BoardHeaderControls({
  primary,
  secondary,
}: {
  primary: React.ReactNode;
  secondary: React.ReactNode;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const panelId = React.useId();

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <div
          id={panelId}
          className={cn(
            "flex-wrap items-center gap-2 md:order-none md:flex md:w-auto",
            expanded ? "order-last flex w-full" : "hidden",
          )}
        >
          {secondary}
        </div>
        {/* `primary` usually arrives from a server component; keying it here
            keeps React's list-key check quiet without asking callers to. */}
        <React.Fragment key="primary">{primary}</React.Fragment>
        <Button
          type="button"
          variant="outline"
          className="gap-2 shadow-sm md:hidden"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={() => setExpanded((value) => !value)}
        >
          <SlidersHorizontal className="size-4" />
          Options
          <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} />
        </Button>
      </div>
    </div>
  );
}
