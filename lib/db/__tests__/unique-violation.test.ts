import { describe, expect, it } from "vitest";

import { uniqueViolation } from "../unique-violation";

describe("uniqueViolation", () => {
  const clash = Object.assign(new Error("duplicate"), { code: "23505", constraint: "ChatTurn_pkey" });

  it("names the constraint, wrapped or not", () => {
    expect(uniqueViolation(clash)).toBe("ChatTurn_pkey");
    expect(uniqueViolation(new Error("query failed", { cause: clash }))).toBe("ChatTurn_pkey");
  });

  it("ignores other errors", () => {
    expect(uniqueViolation(new Error("down"))).toBeNull();
    expect(uniqueViolation(undefined)).toBeNull();
  });
});
