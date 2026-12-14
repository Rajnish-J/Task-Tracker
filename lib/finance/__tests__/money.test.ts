import { describe, expect, it } from "vitest";

import { formatMoney, parseMoneyInput, sumMinor, toMinor } from "@/lib/finance/money";

describe("parseMoneyInput", () => {
  it("reads Indian grouping, the rupee sign and decimals as integer paise", () => {
    expect(parseMoneyInput("1,00,000")).toBe(10_000_000);
    expect(parseMoneyInput("₹ 250.5")).toBe(25_050);
    expect(parseMoneyInput("17.50")).toBe(1_750);
    expect(parseMoneyInput("17.05")).toBe(1_705);
    expect(parseMoneyInput("0.5")).toBe(50);
    expect(parseMoneyInput(".5")).toBe(50);
    expect(parseMoneyInput("12.")).toBe(1_200);
    expect(parseMoneyInput("  60000 ")).toBe(6_000_000);
    expect(parseMoneyInput("Rs. 99")).toBe(9_900);
    expect(parseMoneyInput("INR 10")).toBe(1_000);
    expect(parseMoneyInput("100,000")).toBe(10_000_000);
    expect(parseMoneyInput("0")).toBe(0);
  });

  it("returns null for anything that isn't an amount", () => {
    expect(parseMoneyInput("abc")).toBeNull();
    expect(parseMoneyInput("")).toBeNull();
    expect(parseMoneyInput("₹")).toBeNull();
    expect(parseMoneyInput(".")).toBeNull();
    expect(parseMoneyInput("1.234")).toBeNull();
    expect(parseMoneyInput("1.2.3")).toBeNull();
    expect(parseMoneyInput("12abc")).toBeNull();
    expect(parseMoneyInput("1e5")).toBeNull();
    expect(parseMoneyInput("99999999999999999999")).toBeNull();
  });

  it("rejects negatives unless they are allowed", () => {
    expect(parseMoneyInput("-250")).toBeNull();
    expect(parseMoneyInput("−250")).toBeNull();
    expect(parseMoneyInput("-250", { allowNegative: true })).toBe(-25_000);
    expect(parseMoneyInput("−₹12,500", { allowNegative: true })).toBe(-1_250_000);
    expect(parseMoneyInput("₹-12.5", { allowNegative: true })).toBe(-1_250);
    expect(parseMoneyInput("₹-12.5")).toBeNull();
    // −0 is just 0.
    expect(parseMoneyInput("-0")).toBe(0);
  });
});

describe("formatMoney", () => {
  it("groups the Indian way and hides .00", () => {
    expect(formatMoney(10_000_000)).toBe("₹1,00,000");
    expect(formatMoney(1_00_00_000_00)).toBe("₹1,00,00,000");
    expect(formatMoney(12_345_678_90)).toBe("₹1,23,45,678.90");
    expect(formatMoney(99_900)).toBe("₹999");
    expect(formatMoney(1_000_00)).toBe("₹1,000");
    expect(formatMoney(0)).toBe("₹0");
  });

  it("shows paise when they are not zero", () => {
    expect(formatMoney(1_750)).toBe("₹17.50");
    expect(formatMoney(1_705)).toBe("₹17.05");
    expect(formatMoney(5)).toBe("₹0.05");
  });

  it("marks negatives with a minus, and positives with + when asked", () => {
    expect(formatMoney(-1_250_000)).toBe("−₹12,500");
    expect(formatMoney(48_000, { sign: true })).toBe("+₹480");
    expect(formatMoney(-48_000, { sign: true })).toBe("−₹480");
    expect(formatMoney(0, { sign: true })).toBe("₹0");
  });

  it("has a compact form with K, L and Cr", () => {
    expect(formatMoney(95_000, { compact: true })).toBe("₹950");
    expect(formatMoney(12_500_00, { compact: true })).toBe("₹12.5K");
    expect(formatMoney(1_000_00, { compact: true })).toBe("₹1K");
    expect(formatMoney(1_20_000_00, { compact: true })).toBe("₹1.2L");
    expect(formatMoney(3_40_00_000_00, { compact: true })).toBe("₹3.4Cr");
    expect(formatMoney(-12_550_00, { compact: true })).toBe("−₹12.6K");
  });

  it("round-trips through parseMoneyInput", () => {
    for (const minor of [0, 5, 1_750, 99_999, 10_000_000, 12_345_678_90]) {
      expect(parseMoneyInput(formatMoney(minor))).toBe(minor);
      expect(parseMoneyInput(formatMoney(-minor), { allowNegative: true })).toBe(minor === 0 ? 0 : -minor);
    }
  });

  it("refuses non-integer paise", () => {
    expect(() => formatMoney(17.5)).toThrow(RangeError);
  });
});

describe("sumMinor and toMinor", () => {
  it("sums integer paise", () => {
    expect(sumMinor([1_750, 250, -1_000])).toBe(1_000);
    expect(sumMinor([])).toBe(0);
  });

  it("asserts safe integers", () => {
    expect(() => sumMinor([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError);
    expect(() => sumMinor([0.5])).toThrow(RangeError);
  });

  it("converts driver values in one place", () => {
    expect(toMinor("123456")).toBe(123_456);
    expect(toMinor("-500")).toBe(-500);
    expect(toMinor(42)).toBe(42);
    expect(toMinor(BigInt(7))).toBe(7);
    expect(toMinor(null)).toBe(0);
    expect(toMinor(undefined)).toBe(0);
    expect(() => toMinor("9007199254740993")).toThrow(RangeError);
    expect(() => toMinor("12.5")).toThrow(RangeError);
  });
});
