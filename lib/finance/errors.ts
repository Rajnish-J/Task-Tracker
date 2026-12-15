// The one error type the finance write path throws, mirroring
// lib/health/errors.ts. Schema failures, business rules and missing rows all
// become a FinanceValidationError, which the server actions turn into a
// serializable { ok: false } result. No next/* imports.

// First message per field, keyed by the form field's name.
export type FinanceFieldErrors = Record<string, string>;

// The spec's codes, in the lowercase style health uses:
//   invalid         VALIDATION      the input breaks a rule; fixing the field fixes it
//   not_found       NOT_FOUND       the row is missing or belongs to someone else (never
//                                   "forbidden": that would confirm another user's id exists)
//   archived        ARCHIVED        an archived account or category was picked
//   in_use          IN_USE          can't delete: other rows still point at it
//   conflict        CONFLICT        a unique rule (a name already taken)
//   import_file     IMPORT_FILE     the uploaded workbook can't be read
//   import_changed  IMPORT_CHANGED  the file changed between preview and commit
//   undo_expired    UNDO_EXPIRED    the undo window or token is gone
//   limit                           a safety cap (the ₹1 crore amount limit)
export type FinanceErrorCode =
  | "invalid"
  | "not_found"
  | "archived"
  | "in_use"
  | "conflict"
  | "import_file"
  | "import_changed"
  | "undo_expired"
  | "limit";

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

// Postgres errors we expect when a write races a rule the database also
// enforces: a foreign key still pointing at the row (23503, or 23001 for ON DELETE RESTRICT), a unique index
// (23505) and a CHECK (23514). Drizzle wraps the driver error, so the code may
// sit on `cause`. The raw message (table, constraint, SQL) is never passed on.
export function postgresErrorCode(error: unknown): string | null {
  const read = (value: unknown) =>
    typeof value === "object" && value !== null && "code" in value && typeof value.code === "string" ? value.code : null;
  const direct = read(error);
  if (direct && /^[0-9A-Z]{5}$/.test(direct)) return direct;
  const cause = typeof error === "object" && error !== null && "cause" in error ? read(error.cause) : null;
  return cause && /^[0-9A-Z]{5}$/.test(cause) ? cause : null;
}

export function mapDatabaseError(error: unknown): FinanceValidationError | null {
  switch (postgresErrorCode(error)) {
    // 23001 is restrict_violation: the ON DELETE RESTRICT foreign keys raise it
    // rather than 23503.
    case "23001":
    case "23503":
      return new FinanceValidationError("in_use", "That is still in use by other records. Archive it instead, or change those records first.");
    case "23505":
      return new FinanceValidationError("conflict", "That already exists. Choose a different name.");
    case "23514":
      return new FinanceValidationError("invalid", "That value isn't allowed. Check the amount and dates, then try again.");
    default:
      return null;
  }
}
