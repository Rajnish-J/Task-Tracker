"use client";

import { CircleAlert } from "lucide-react";

import type { FieldErrors } from "@/lib/health/errors";
import { cn } from "@/lib/utils";

// The error summary for a health form (spec 10 HT-VALID-04). It's always
// mounted as a polite live region, so a screen reader announces the messages
// as soon as a submit fails, even though each field shows its own message
// inline.
//
// - Hidden (the default): announced only. Short dialogs already show every
//   message under its field.
// - Visible: a list keyed by field, each item focusing its field. Use it on
//   long forms where the first error may be scrolled out of view.

type HealthFormErrorsProps = {
  errors: FieldErrors;
  // Field ids are `${idPrefix}-${field}`, as useHealthField builds them.
  idPrefix?: string;
  // Labels for the visible list ("Weight" rather than "weightKg").
  labels?: Partial<Record<string, string>>;
  visible?: boolean;
  className?: string;
};

export function HealthFormErrors({ errors, idPrefix, labels, visible = false, className }: HealthFormErrorsProps) {
  const entries = Object.entries(errors);
  const count = entries.length;
  const heading = count === 1 ? "1 thing needs fixing" : `${count} things need fixing`;

  return (
    <div role="status" aria-live="polite" aria-atomic="true" className={cn(!visible && "sr-only", className)}>
      {count === 0 ? null : visible ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
          <p className="flex items-center gap-2 font-medium text-destructive">
            <CircleAlert aria-hidden="true" className="size-4 shrink-0" />
            {heading}
          </p>
          <ul className="mt-2 space-y-1 pl-6">
            {entries.map(([field, message]) => (
              <li key={field}>
                <button
                  type="button"
                  className="text-left underline-offset-2 hover:underline focus-visible:underline"
                  onClick={() => focusField(idPrefix, field)}
                >
                  {labels?.[field] ? `${labels[field]}: ` : null}
                  {message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        `${heading}. ${entries.map(([, message]) => message).join(" ")}`
      )}
    </div>
  );
}

function focusField(idPrefix: string | undefined, field: string) {
  const element = idPrefix ? document.getElementById(`${idPrefix}-${field}`) : null;
  element?.focus();
}

// Focuses the first control the browser marks invalid inside `root`, in
// document order, so the user lands on the first thing to fix.
export function focusFirstInvalid(root: HTMLElement | null) {
  root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
