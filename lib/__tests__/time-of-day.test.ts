import { describe, expect, it } from "vitest";

import { clampTime, formatTimeValue, isChoiceAllowed, parseTime, toTimeValue } from "@/lib/time-of-day";

describe("time of day", () => {
  it("converts between 24-hour values and 12-hour parts", () => {
    expect(parseTime("00:05")).toEqual({ hour: 12, minute: 5, period: "AM" });
    expect(parseTime("12:00")).toEqual({ hour: 12, minute: 0, period: "PM" });
    expect(parseTime("23:59")).toEqual({ hour: 11, minute: 59, period: "PM" });
    for (const value of ["00:00", "09:30", "12:45", "17:01"]) expect(toTimeValue(parseTime(value)!)).toBe(value);
  });

  it("rejects what isn't a time", () => {
    for (const value of ["", "24:00", "9:30", undefined]) expect(parseTime(value)).toBeNull();
    expect(formatTimeValue("")).toBe("");
  });

  it("formats on a 12-hour clock", () => {
    expect(formatTimeValue("16:35")).toBe("4:35 PM");
    expect(formatTimeValue("00:00")).toBe("12:00 AM");
  });

  it("closes choices after the latest allowed time", () => {
    const at = parseTime("14:30")!;
    expect(isChoiceAllowed(at, "period", "11:59")).toBe(false);
    expect(isChoiceAllowed(at, "period", "12:00")).toBe(true);
    expect(isChoiceAllowed({ ...at, hour: 3 }, "hour", "14:30")).toBe(false);
    expect(isChoiceAllowed({ ...at, minute: 30 }, "minute", "14:30")).toBe(true);
    expect(isChoiceAllowed({ ...at, minute: 31 }, "minute", "14:30")).toBe(false);
    expect(isChoiceAllowed(at, "minute")).toBe(true);
  });

  it("pulls a later time back to the latest allowed", () => {
    expect(clampTime(parseTime("15:10")!, "14:30")).toBe("14:30");
    expect(clampTime(parseTime("08:10")!, "14:30")).toBe("08:10");
  });
});
