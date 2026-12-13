"use client";

import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

// Number input with its unit shown inside the field ("177 cm") and without
// the browser's spinner arrows. Arrow keys still step the value.
export function UnitInput({
  unit,
  className,
  wrapperClassName,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type"> & { unit: string; wrapperClassName?: string }) {
  return (
    <div className={cn("relative", wrapperClassName)}>
      <Input
        type="number"
        inputMode="decimal"
        {...props}
        className={cn(
          "h-9 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          unit.length > 3 ? "pr-14" : "pr-10",
          className,
        )}
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted-foreground"
      >
        {unit}
      </span>
    </div>
  );
}
