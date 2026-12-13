"use client";

import * as React from "react";
import { toast } from "sonner";

import type { HealthActionResult } from "@/app/health-actions";
import { Button } from "@/components/ui/button";
import type { FieldErrors } from "@/lib/health/schemas";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// Form wrapper for health server actions that return HealthActionResult.
// Unlike <form action>, it submits through onSubmit + a transition so React
// does not reset the fields afterwards: on a validation error everything the
// user typed stays put and each field shows its message inline.

type HealthFormContextValue = {
  pending: boolean;
  errors: FieldErrors;
  idPrefix: string;
};

const HealthFormContext = React.createContext<HealthFormContextValue>({
  pending: false,
  errors: {},
  idPrefix: "health",
});

export function useHealthForm() {
  return React.useContext(HealthFormContext);
}

type HealthFormProps<T> = Omit<React.ComponentProps<"form">, "action" | "onSubmit"> & {
  action: (formData: FormData) => Promise<HealthActionResult<T>>;
  onSuccess?: (data: T) => void;
  successMessage?: string | ((data: T) => string);
  // Namespaces field ids when several forms share a page.
  idPrefix?: string;
};

export function HealthForm<T>({
  action,
  onSuccess,
  successMessage,
  idPrefix = "health",
  className,
  children,
  ...props
}: HealthFormProps<T>) {
  const [pending, startTransition] = React.useTransition();
  const [errors, setErrors] = React.useState<FieldErrors>({});

  const value = React.useMemo(() => ({ pending, errors, idPrefix }), [pending, errors, idPrefix]);

  return (
    <HealthFormContext.Provider value={value}>
      <form
        {...props}
        noValidate
        className={className}
        onSubmit={(event) => {
          event.preventDefault();
          const formData = new FormData(event.currentTarget);
          startTransition(async () => {
            try {
              const result = await action(formData);
              if (result.ok) {
                setErrors({});
                const message = typeof successMessage === "function" ? successMessage(result.data) : successMessage;
                if (message) toast.success(message);
                onSuccess?.(result.data);
              } else {
                setErrors(result.fieldErrors);
                toast.error(result.message);
              }
            } catch (error) {
              if (isRedirectError(error)) throw error;
              toast.error("Something went wrong. Please try again.");
            }
          });
        }}
      >
        {children}
      </form>
    </HealthFormContext.Provider>
  );
}

// Props to spread on an input so it's labelled, marked invalid and linked to
// its message.
export function useHealthField(name: string) {
  const { errors, idPrefix } = useHealthForm();
  const id = `${idPrefix}-${name}`;
  const error = errors[name];
  return {
    id,
    name,
    error,
    inputProps: {
      id,
      name,
      "aria-invalid": error ? true : undefined,
      "aria-describedby": error ? `${id}-error` : `${id}-hint`,
    },
  };
}

export function HealthField({
  name,
  label,
  hint,
  className,
  children,
}: {
  name: string;
  label: React.ReactNode;
  hint?: React.ReactNode;
  className?: string;
  // Render-prop receives the input props from useHealthField.
  children: (inputProps: ReturnType<typeof useHealthField>["inputProps"]) => React.ReactNode;
}) {
  const field = useHealthField(name);
  return (
    <div className={cn("space-y-1.5", className)}>
      <label className="text-sm font-medium" htmlFor={field.id}>
        {label}
      </label>
      {children(field.inputProps)}
      <FieldMessage id={field.id} error={field.error} hint={hint} />
    </div>
  );
}

export function FieldMessage({ id, error, hint }: { id: string; error?: string; hint?: React.ReactNode }) {
  if (error) {
    return (
      <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
        {error}
      </p>
    );
  }
  if (!hint) return null;
  return (
    <p id={`${id}-hint`} className="text-xs text-muted-foreground">
      {hint}
    </p>
  );
}

export function HealthSubmitButton({
  children,
  pendingLabel = "Saving...",
  ...props
}: React.ComponentProps<typeof Button> & { pendingLabel?: string }) {
  const { pending } = useHealthForm();
  return (
    <Button type="submit" disabled={pending} aria-busy={pending || undefined} {...props}>
      {pending ? pendingLabel : children}
    </Button>
  );
}
