"use client";

import * as React from "react";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";

export type ChoiceOption<V extends string> = {
  value: V;
  label: React.ReactNode;
  description?: React.ReactNode;
};

// A radio group drawn as cards (or compact pills). Native radio inputs keep it
// keyboard-accessible (arrow keys move the selection) and post with the form.
export function ChoiceGroup<V extends string>({
  name,
  legend,
  options,
  value,
  defaultValue,
  onValueChange,
  variant = "card",
  columns = 1,
  error,
  errorId,
  className,
}: {
  name: string;
  legend: React.ReactNode;
  options: ChoiceOption<V>[];
  value?: V;
  defaultValue?: V;
  onValueChange?: (value: V) => void;
  variant?: "card" | "pill";
  columns?: 1 | 2 | 3 | 4;
  error?: string;
  errorId?: string;
  className?: string;
}) {
  const groupId = React.useId();
  const controlled = value !== undefined;
  const [inner, setInner] = React.useState<V | undefined>(defaultValue);
  const selected = controlled ? value : inner;

  return (
    <fieldset
      className={cn("space-y-2", className)}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errorId : undefined}
    >
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div
        className={cn(
          "grid gap-2",
          columns === 2 && "sm:grid-cols-2",
          columns === 3 && "sm:grid-cols-3",
          columns === 4 && "grid-cols-2 sm:grid-cols-4",
        )}
      >
        {options.map((option) => {
          const checked = selected === option.value;
          const id = `${groupId}-${option.value}`;
          return (
            <label
              key={option.value}
              htmlFor={id}
              className={cn(
                "relative flex cursor-pointer gap-3 rounded-xl border bg-card/60 text-left transition-colors",
                "has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                variant === "card" ? "items-start p-3.5" : "items-center justify-center px-3 py-2 text-sm",
                checked
                  ? "border-emerald-500/70 bg-emerald-500/10 dark:border-emerald-400/60"
                  : "border-border hover:bg-muted/60",
                error && !checked && "border-destructive/50",
              )}
            >
              <input
                id={id}
                type="radio"
                name={name}
                value={option.value}
                checked={checked}
                onChange={() => {
                  if (!controlled) setInner(option.value);
                  onValueChange?.(option.value);
                }}
                className="sr-only"
              />
              {variant === "card" ? (
                <>
                  <span
                    aria-hidden
                    className={cn(
                      "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                      checked ? "border-emerald-500 bg-emerald-500 text-white" : "border-muted-foreground/40",
                    )}
                  >
                    {checked ? <Check className="size-3" /> : null}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{option.label}</span>
                    {option.description ? (
                      <span className="mt-0.5 block text-xs text-muted-foreground">{option.description}</span>
                    ) : null}
                  </span>
                </>
              ) : (
                <span className={cn("font-medium", checked && "text-emerald-700 dark:text-emerald-300")}>
                  {option.label}
                </span>
              )}
            </label>
          );
        })}
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
