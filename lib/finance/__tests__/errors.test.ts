import { describe, expect, it } from "vitest";

import {
  FINANCE_UNKNOWN_ERROR,
  FinanceValidationError,
  financeFieldError,
  mapDatabaseError,
  postgresErrorCode,
  toFinanceActionFailure,
  unknownFinanceFailure,
} from "@/lib/finance/errors";

describe("FinanceValidationError", () => {
  it("carries a code and field errors", () => {
    const error = new FinanceValidationError("in_use", "Used by 214 transactions.", { name: "In use." });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("FinanceValidationError");
    expect(error.code).toBe("in_use");
    expect(error.fieldErrors).toEqual({ name: "In use." });
  });

  it("financeFieldError puts the message on one field", () => {
    const error = financeFieldError("conflict", "name", "You already have that.");
    expect(error.fieldErrors).toEqual({ name: "You already have that." });
    expect(error.message).toBe("You already have that.");
  });
});

describe("toFinanceActionFailure", () => {
  it("turns our errors into a plain serializable failure, keeping the spec's codes", () => {
    for (const code of ["invalid", "not_found", "archived", "in_use", "conflict", "import_changed", "undo_expired"] as const) {
      const failure = toFinanceActionFailure(financeFieldError(code, "x", "Message."));
      expect(failure).toEqual({ ok: false, code, fieldErrors: { x: "Message." }, message: "Message." });
      expect(JSON.parse(JSON.stringify(failure))).toEqual(failure);
    }
  });

  it("returns null for anything else, so it can't reach the browser", () => {
    expect(toFinanceActionFailure(new Error('select * from "FinanceTransaction" where…'))).toBeNull();
    expect(toFinanceActionFailure(null)).toBeNull();
    expect(toFinanceActionFailure("boom")).toBeNull();
  });

  it("the unknown failure is the generic message", () => {
    expect(unknownFinanceFailure()).toEqual({ ok: false, code: "unknown", fieldErrors: {}, message: FINANCE_UNKNOWN_ERROR });
    expect(FINANCE_UNKNOWN_ERROR).toBe("Something went wrong. Please try again.");
  });
});

describe("mapDatabaseError", () => {
  const pg = (code: string) =>
    Object.assign(new Error(`insert into "FinanceAccount" violates constraint "FinanceAccount_userId_key" (${code})`), { code });

  it("maps FK restrict, unique and check violations to our codes", () => {
    expect(mapDatabaseError(pg("23503"))?.code).toBe("in_use");
    expect(mapDatabaseError(pg("23001"))?.code).toBe("in_use");
    expect(mapDatabaseError(pg("23505"))?.code).toBe("conflict");
    expect(mapDatabaseError(pg("23514"))?.code).toBe("invalid");
  });

  it("finds the code on a wrapped driver error", () => {
    const wrapped = new Error("Failed query: insert into …", { cause: pg("23505") });
    expect(postgresErrorCode(wrapped)).toBe("23505");
    expect(mapDatabaseError(wrapped)?.code).toBe("conflict");
  });

  it("never shows the raw SQL, table or constraint name", () => {
    for (const code of ["23001", "23503", "23505", "23514"]) {
      const message = mapDatabaseError(pg(code))?.message ?? "";
      expect(message).not.toMatch(/insert|select|violates|constraint|Finance[A-Z]|_key|\(23/);
    }
  });

  it("leaves unrelated errors alone", () => {
    expect(mapDatabaseError(new Error("connection reset"))).toBeNull();
    expect(mapDatabaseError(Object.assign(new Error("x"), { code: "ECONNRESET" }))).toBeNull();
    expect(mapDatabaseError(undefined)).toBeNull();
  });
});
