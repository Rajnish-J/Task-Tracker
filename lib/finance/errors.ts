// The one error type the finance write path throws, mirroring
// lib/health/errors.ts. Schema failures, business rules and missing rows all
// become a FinanceValidationError, which the server actions turn into a
// serializable { ok: false } result. No next/* imports.

// First message per field, keyed by the form field's name.
export type FinanceFieldErrors = Record<string, string>;

// invalid    the input breaks a rule; fixing the field fixes it
// not_found  the row is missing or belongs to someone else (never "forbidden":
//            that would confirm another user's id exists)
// limit      a safety cap (the ₹1 crore amount limit)
export type FinanceErrorCode = "invalid" | "not_found" | "limit";

export class FinanceValidationError extends Error {
  constructor(
    readonly code: FinanceErrorCode,
    message: string,
    readonly fieldErrors: FinanceFieldErrors = {},
  ) {
    super(message);
    this.name = "FinanceValidationError";
  }
}

export type FinanceActionErrorCode = FinanceErrorCode | "unknown";

export type FinanceActionFailure = {
  ok: false;
  code: FinanceActionErrorCode;
  fieldErrors: FinanceFieldErrors;
  message: string;
};

export type FinanceActionResult<T = undefined> = { ok: true; data: T } | FinanceActionFailure;

export const FINANCE_UNKNOWN_ERROR = "Something went wrong. Please try again.";

// The serializable failure for a thrown error, or null when it isn't one of
// ours. Only messages we wrote reach the browser.
export function toFinanceActionFailure(error: unknown): FinanceActionFailure | null {
  if (!(error instanceof FinanceValidationError)) return null;
  return { ok: false, code: error.code, fieldErrors: { ...error.fieldErrors }, message: error.message };
}

export function unknownFinanceFailure(): FinanceActionFailure {
  return { ok: false, code: "unknown", fieldErrors: {}, message: FINANCE_UNKNOWN_ERROR };
}

// An error about one field: the same text is the summary and the inline message.
export function financeFieldError(code: FinanceErrorCode, field: string, message: string): FinanceValidationError {
  return new FinanceValidationError(code, message, { [field]: message });
}
