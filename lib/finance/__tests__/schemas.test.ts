import { describe, expect, it } from "vitest";

import {
  descriptionSchema,
  idSchema,
  isoDateSchema,
  monthSchema,
  moneySchema,
  nameSchema,
  transactionSchema,
} from "@/lib/finance/schemas";

// The shared primitives every finance schema is built from (spec 13
// FT-VALID-01). Domain schemas have their own files; this one pins the rules
// in the spec's catalog.

const TODAY = "2026-12-15";

describe("moneySchema", () => {
  it("reads typed amounts into paise, with Indian grouping, ₹ and spaces", () => {
    expect(moneySchema.parse("250")).toBe(25000);
    expect(moneySchema.parse("1,00,000")).toBe(10000000);
    expect(moneySchema.parse(" ₹ 99.5 ")).toBe(9950);
    expect(moneySchema.parse("0.01")).toBe(1);
  });

  it("accepts a number as rupees", () => {
    expect(moneySchema.parse(250.5)).toBe(25050);
    expect(moneySchema.parse(1)).toBe(100);
  });

  it("rejects 3 decimals, zero, negatives and non-amounts in plain words", () => {
    for (const bad of ["1.234", "0", "-5", "abc", "", 1.234, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(moneySchema.safeParse(bad).success, String(bad)).toBe(false);
    }
    expect(moneySchema.safeParse("0").error?.issues[0].message).toBe("Enter an amount above ₹0.");
  });

  it("caps at ₹1 crore", () => {
    expect(moneySchema.parse("1,00,00,000")).toBe(1000000000);
    expect(moneySchema.safeParse("1,00,00,000.01").error?.issues[0].message).toBe("That amount is above ₹1 crore.");
  });

  it("rejects a missing value", () => {
    expect(moneySchema.safeParse(undefined).error?.issues[0].message).toBe("Enter the amount.");
  });
});

describe("isoDateSchema", () => {
  it("accepts real calendar days only", () => {
    expect(isoDateSchema.parse("2026-02-28")).toBe("2026-02-28");
    for (const bad of ["2026-02-30", "2026-13-01", "26-01-01", "", "2026-1-1"]) {
      expect(isoDateSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("monthSchema", () => {
  it("reads a month picker value or a first-of-month date as a month key", () => {
    expect(monthSchema.parse("2026-03")).toBe("2026-03");
    expect(monthSchema.parse("2026-03-01")).toBe("2026-03");
  });

  it("rejects other days and bad months", () => {
    for (const bad of ["2026-03-15", "2026-13", "March", ""]) {
      expect(monthSchema.safeParse(bad).success, bad).toBe(false);
    }
  });
});

describe("idSchema", () => {
  it("accepts cuid2-shaped ids and rejects anything else", () => {
    expect(idSchema.parse("k3j9x0abcd")).toBe("k3j9x0abcd");
    for (const bad of ["", "A-B", "a b", "x".repeat(65), "'; drop table", 12]) {
      expect(idSchema.safeParse(bad).success, String(bad)).toBe(false);
    }
  });
});

describe("nameSchema", () => {
  it("trims and allows 1 to 60 characters", () => {
    expect(nameSchema.parse("  Cash  ")).toBe("Cash");
    expect(nameSchema.parse("x".repeat(60))).toHaveLength(60);
    expect(nameSchema.safeParse("x".repeat(61)).success).toBe(false);
    expect(nameSchema.safeParse("   ").success).toBe(false);
  });

  it("needs letters or numbers, not just an emoji", () => {
    expect(nameSchema.safeParse("🍜").success).toBe(false);
    expect(nameSchema.parse("🍜 Food")).toBe("🍜 Food");
  });
});

describe("descriptionSchema", () => {
  it("trims, drops control characters and treats empty as missing", () => {
    expect(descriptionSchema.parse("  lunch \u0000 with\tteam\n")).toBe("lunch with team");
    expect(descriptionSchema.parse("   ")).toBeUndefined();
    expect(descriptionSchema.parse(null)).toBeUndefined();
    expect(descriptionSchema.parse(undefined)).toBeUndefined();
  });

  it("allows 200 characters and rejects 201", () => {
    expect(descriptionSchema.safeParse("x".repeat(200)).success).toBe(true);
    expect(descriptionSchema.safeParse("x".repeat(201)).success).toBe(false);
  });
});

describe("transactionSchema", () => {
  const base = { amount: "250", occurredOn: TODAY, accountId: "acct1", categoryId: "cat1" };

  it("parses a valid expense and reports the paise", () => {
    const parsed = transactionSchema(TODAY).parse({ kind: "expense", ...base });
    expect(parsed).toMatchObject({ kind: "expense", amount: 25000 });
  });

  it("rejects a future date, an old date and a transfer to the same account", () => {
    const schema = transactionSchema(TODAY);
    expect(schema.safeParse({ kind: "expense", ...base, occurredOn: "2026-12-16" }).success).toBe(false);
    expect(schema.safeParse({ kind: "expense", ...base, occurredOn: "2016-12-14" }).success).toBe(false);
    expect(schema.safeParse({ kind: "expense", ...base, occurredOn: "2016-12-15" }).success).toBe(true);
    expect(
      schema.safeParse({ kind: "transfer", amount: "5", occurredOn: TODAY, accountId: "a", toAccountId: "a" }).success,
    ).toBe(false);
  });

  it("rejects an unknown kind", () => {
    expect(transactionSchema(TODAY).safeParse({ kind: "gift", ...base }).success).toBe(false);
  });
});
