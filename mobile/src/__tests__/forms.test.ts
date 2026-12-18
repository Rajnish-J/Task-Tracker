import { z } from "zod";

import { fieldErrors, groupAmountText, paiseToText, parseNumber, sanitizeAmount, textToPaise } from "~/lib/ui/forms";

describe("form helpers", () => {
  it("groups amounts in the Indian style", () => {
    expect(groupAmountText("100000")).toBe("1,00,000");
    expect(groupAmountText("1234567.5")).toBe("12,34,567.5");
    expect(groupAmountText("999")).toBe("999");
  });
  it("limits to two decimals and strips junk", () => {
    expect(sanitizeAmount("₹12.345abc")).toBe("12.34");
    expect(sanitizeAmount("1.2.3")).toBe("1.23");
  });
  it("converts paise both ways", () => {
    expect(textToPaise("1,00,000")).toBe(10000000);
    expect(textToPaise("99.5")).toBe(9950);
    expect(paiseToText(1750)).toBe("17.50");
    expect(paiseToText(null)).toBe("");
  });
  it("parses numbers", () => {
    expect(parseNumber("12.5")).toBe(12.5);
    expect(parseNumber("-")).toBeNull();
    expect(parseNumber("")).toBeNull();
  });
  it("maps zod issues to field messages", () => {
    const s = z.object({ name: z.string().min(1, "Enter a name.") });
    expect(fieldErrors(s, { name: "" }).errors).toEqual({ name: "Enter a name." });
    expect(fieldErrors(s, { name: "x" }).data).toEqual({ name: "x" });
  });
});
