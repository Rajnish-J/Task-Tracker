// The one error type the health write path throws (spec 10). Schema failures,
// business rules and missing rows all become a HealthValidationError, which the
// server actions turn into a serializable { ok: false } result and the forms
// into inline messages. No next/* imports: lib/health stays framework-free.

// First message per field, keyed by the form field's name.
export type FieldErrors = Record<string, string>;

// invalid    the input breaks a rule; fixing the field fixes it
// not_found  the row is missing or belongs to someone else (never "forbidden":
//            that would confirm another user's id exists)
// limit      a safety cap (daily water, calorie floor)
// conflict   the row already exists (a custom food with the same name)
export type HealthErrorCode = "invalid" | "not_found" | "limit" | "conflict";

export class HealthValidationError extends Error {
  constructor(
    readonly code: HealthErrorCode,
    message: string,
    readonly fieldErrors: FieldErrors = {},
  ) {
    super(message);
    this.name = "HealthValidationError";
  }

  // The field the error is about, when there is one.
  get field(): string | undefined {
    return Object.keys(this.fieldErrors)[0];
  }
}

// What a server action returns on failure. "unknown" is anything that isn't a
// HealthValidationError (a dropped database connection, a bug): logged on the
// server, shown as HEALTH_UNKNOWN_ERROR, and safe to retry with the same
// values. The other codes are about the input, so retrying won't help.
export type HealthActionErrorCode = HealthErrorCode | "unknown";

export type HealthActionFailure = {
  ok: false;
  code: HealthActionErrorCode;
  fieldErrors: FieldErrors;
  message: string;
};

export const HEALTH_UNKNOWN_ERROR = "Something went wrong. Please try again.";

// The serializable failure for a thrown error, or null when it isn't one of
// ours. Only the message we wrote reaches the browser: never a stack trace or
// a database error's text.
export function toActionFailure(error: unknown): HealthActionFailure | null {
  if (!(error instanceof HealthValidationError)) return null;
  return { ok: false, code: error.code, fieldErrors: { ...error.fieldErrors }, message: error.message };
}

export function unknownActionFailure(): HealthActionFailure {
  return { ok: false, code: "unknown", fieldErrors: {}, message: HEALTH_UNKNOWN_ERROR };
}

// An error about one field: the same text is the summary and the inline message.
export function fieldError(code: HealthErrorCode, field: string, message: string): HealthValidationError {
  return new HealthValidationError(code, message, { [field]: message });
}
