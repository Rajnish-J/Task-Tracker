"use client";

import * as React from "react";
import { toast } from "sonner";

import type { HealthActionResult } from "@/app/health-actions";
import { focusFirstInvalid, HealthFormErrors } from "@/components/health/health-form-errors";
import { Button } from "@/components/ui/button";
import { networkFailure } from "@/lib/health/feedback";
import type { FieldErrors } from "@/lib/health/validation";
import { isRedirectError } from "@/lib/toast-action";
import { cn } from "@/lib/utils";

// Form wrapper for health server actions that return HealthActionResult.
// Unlike <form action>, it submits through onSubmit + a transition so React
// does not reset the fields afterwards: on a validation error everything the
// user typed stays put and each field shows its message inline.
//
// Spec 9 HT-ADD-05: an optional `validate` runs the shared Zod schema in the
// browser first, so a bad field is flagged inline without a round trip (the
// server still validates). Field errors are shown inline only, never also as
// a toast. A request that fails to reach the server offers Retry.
//
// Spec 10 HT-VALID-04: after a failed submit, focus moves to the first
// invalid field and an aria-live summary announces the messages. A server
// error that isn't about the input (code "unknown") toasts with Retry, like a
// network failure; a validation failure never offers Retry, since resending
// the same values would fail the same way.
export type HealthSuccessMessage = string | { title: string; description?: string };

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
  successMessage?: HealthSuccessMessage | ((data: T) => HealthSuccessMessage);
  // Client-side check before submitting; field errors or null.
  validate?: (formData: FormData) => FieldErrors | null;
  // Names the action in the network-failure toast ("save the weigh-in").
  actionLabel?: string;
  // Namespaces field ids when several forms share a page.
  idPrefix?: string;
  // Show the error summary as a visible list (long forms); it is always
  // announced to screen readers either way.
  errorSummary?: boolean;
  // Labels for the visible summary, keyed by field name.
  errorLabels?: Partial<Record<string, string>>;
};

export function HealthForm<T>({
  action,
  onSuccess,
  successMessage,
  validate,
  actionLabel = "save this",
  idPrefix = "health",
  errorSummary = false,
  errorLabels,
  className,
  children,
  ...props
}: HealthFormProps<T>) {
  const [pending, startTransition] = React.useTransition();
  const [errors, setErrors] = React.useState<FieldErrors>({});
  const formRef = React.useRef<HTMLFormElement | null>(null);
  // Bumped on every failed submit; focusing waits for the errors to render.
  const [focusRequest, setFocusRequest] = React.useState(0);

  React.useEffect(() => {
    if (focusRequest > 0) focusFirstInvalid(formRef.current);
  }, [focusRequest]);

  const showErrors = React.useCallback((next: FieldErrors) => {
    setErrors(next);
    if (Object.keys(next).length > 0) setFocusRequest((count) => count + 1);
  }, []);

  const value = React.useMemo(() => ({ pending, errors, idPrefix }), [pending, errors, idPrefix]);

  return (
    <HealthFormContext.Provider value={value}>
      <form
        {...props}
        noValidate
        className={className}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          formRef.current = event.currentTarget;
          const formData = new FormData(event.currentTarget);
          const clientErrors = validate?.(formData);
          if (clientErrors && Object.keys(clientErrors).length > 0) {
            showErrors(clientErrors);
            return;
          }
          const run = () =>
            startTransition(async () => {
              try {
                const result = await action(formData);
                if (result.ok) {
                  setErrors({});
                  const message = typeof successMessage === "function" ? successMessage(result.data) : successMessage;
                  if (typeof message === "string") toast.success(message);
                  else if (message) toast.success(message.title, { description: message.description });
                  onSuccess?.(result.data);
                } else if (result.code === "unknown") {
                  // Not about the input: the same values may well work again.
                  toast.error(result.message, { action: { label: "Retry", onClick: run } });
                } else {
                  showErrors(result.fieldErrors);
                  // Field errors are shown inline; only a form-level problem toasts.
                  if (Object.keys(result.fieldErrors).length === 0) toast.error(result.message);
                }
              } catch (error) {
                if (isRedirectError(error)) throw error;
                toast.error(networkFailure(actionLabel), { action: { label: "Retry", onClick: run } });
              }
            });
          run();
        }}
      >
        <HealthFormErrors errors={errors} idPrefix={idPrefix} labels={errorLabels} visible={errorSummary} />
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
