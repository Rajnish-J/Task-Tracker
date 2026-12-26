import { describe, expect, it, vi } from "vitest";

import { MutationError, parseOptionalDate } from "@/lib/db/mutations";

vi.mock("@/lib/db", () => ({ db: {} }));

describe("parseOptionalDate", () => {
  it("accepts real dates, including a leap day", () => {
    expect(parseOptionalDate("2028-02-29")?.toISOString()).toBe("2028-02-29T00:00:00.000Z");
    expect(parseOptionalDate(" 2027-01-31 ")?.toISOString()).toBe("2027-01-31T00:00:00.000Z");
  });

  it("treats an empty value as no date", () => {
    expect(parseOptionalDate("")).toBeNull();
    expect(parseOptionalDate()).toBeNull();
  });

  it.each(["2027-02-31", "2027-02-29", "2027-13-01", "2027-1-5", "tomorrow", "2027-02-01T10:00"])(
    "refuses %s",
    (value) => {
      expect(() => parseOptionalDate(value)).toThrow(MutationError);
      // Not the default "not_found", which forms turn into a 404 page.
      expect(() => parseOptionalDate(value)).toThrow(expect.objectContaining({ code: "invalid" }));
    },
  );
});
