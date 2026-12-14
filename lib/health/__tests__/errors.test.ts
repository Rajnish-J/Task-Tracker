import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  fieldError,
  HEALTH_UNKNOWN_ERROR,
  HealthValidationError,
  toActionFailure,
  unknownActionFailure,
} from "@/lib/health/errors";
import { assertWaterDailyCap } from "@/lib/health/rules";

describe("HealthValidationError", () => {
  it("carries a code, field errors and the first field", () => {
    const error = new HealthValidationError("invalid", "Check the highlighted fields.", { weightKg: "Too heavy.", notes: "Too long." });
    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("HealthValidationError");
    expect(error.field).toBe("weightKg");
    expect(new HealthValidationError("not_found", "Gone.").field).toBeUndefined();
  });

  it("fieldError puts the message on one field", () => {
    const error = fieldError("conflict", "name", "You already have that food.");
    expect(error.code).toBe("conflict");
    expect(error.message).toBe("You already have that food.");
    expect(error.fieldErrors).toEqual({ name: "You already have that food." });
  });
});

describe("toActionFailure", () => {
  it("turns our errors into a plain, serializable failure", () => {
    const failure = toActionFailure(fieldError("invalid", "amountMl", "Enter an amount from 1 to 5,000 ml."));
    expect(failure).toEqual({
      ok: false,
      code: "invalid",
      fieldErrors: { amountMl: "Enter an amount from 1 to 5,000 ml." },
      message: "Enter an amount from 1 to 5,000 ml.",
    });
    expect(JSON.parse(JSON.stringify(failure))).toEqual(failure);
    expect(failure).not.toHaveProperty("stack");
  });

  it("keeps a rule's code, so limits and missing rows stay distinguishable", () => {
    let thrown: unknown;
    try {
      assertWaterDailyCap(15000, 1);
    } catch (error) {
      thrown = error;
    }
    expect(toActionFailure(thrown)).toMatchObject({ code: "limit", fieldErrors: { amountMl: expect.any(String) } });
  });

  it("ignores anything else, which the action logs and reports as unknown", () => {
    const dbError = Object.assign(new Error('duplicate key value violates unique constraint "FoodItem_pkey"'), { code: "23505" });
    expect(toActionFailure(dbError)).toBeNull();
    expect(toActionFailure("boom")).toBeNull();
    const unknown = unknownActionFailure();
    expect(unknown).toEqual({ ok: false, code: "unknown", fieldErrors: {}, message: HEALTH_UNKNOWN_ERROR });
    expect(unknown.message).not.toMatch(/constraint|duplicate|FoodItem/);
  });
});

describe("server actions never leak raw errors", () => {
  const source = readFileSync(join(__dirname, "..", "..", "..", "app", "health-actions.ts"), "utf8");

  it("routes every caught error through fromMutationError", () => {
    const catches = source.match(/catch \(error\) \{\s*([^}]*)\}/g) ?? [];
    expect(catches.length).toBeGreaterThan(15);
    for (const block of catches) expect(block).toMatch(/return fromMutationError\(error\)/);
  });

  it("rethrows only Next's control-flow errors and logs the rest", () => {
    const helper = /function fromMutationError[\s\S]*?\n\}/.exec(source)?.[0] ?? "";
    expect(helper).toMatch(/unstable_rethrow\(error\)/);
    expect(helper).toMatch(/console\.error/);
    expect(helper).toMatch(/unknownActionFailure\(\)/);
    expect(helper).not.toMatch(/throw error/);
  });
});
