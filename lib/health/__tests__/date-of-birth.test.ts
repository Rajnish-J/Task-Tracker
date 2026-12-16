import { describe, expect, it } from "vitest";

import { HEALTH_LIMITS } from "@/lib/health/constants";
import {
  birthYears,
  clampDobParts,
  daysInMonth,
  dobDayCount,
  joinDobParts,
  splitIsoDate,
} from "@/lib/health/date-of-birth";

describe("date of birth parts", () => {
  it("splits and joins an ISO date", () => {
    expect(splitIsoDate("1996-02-29")).toEqual({ year: "1996", month: "2", day: "29" });
    expect(joinDobParts({ year: "1996", month: "2", day: "9" })).toBe("1996-02-09");
    expect(splitIsoDate("")).toEqual({ year: "", month: "", day: "" });
    expect(joinDobParts({ year: "1996", month: "", day: "9" })).toBe("");
  });

  it("counts days per month, leap years included", () => {
    expect(daysInMonth(1996, 2)).toBe(29);
    expect(daysInMonth(1997, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(1997, 4)).toBe(30);
    expect(dobDayCount({ day: "", month: "2", year: "" })).toBe(29);
    expect(dobDayCount({ day: "", month: "", year: "" })).toBe(31);
  });

  it("clamps the day into the month", () => {
    expect(clampDobParts({ day: "31", month: "4", year: "1990" }).day).toBe("30");
    expect(clampDobParts({ day: "29", month: "2", year: "1997" }).day).toBe("28");
    expect(clampDobParts({ day: "29", month: "2", year: "" }).day).toBe("29");
    expect(clampDobParts({ day: "15", month: "2", year: "1997" }).day).toBe("15");
  });

  it("offers the years a valid age allows, newest first", () => {
    const years = birthYears("2026-12-16");
    expect(years[0]).toBe(2026 - HEALTH_LIMITS.ageYears.min);
    expect(years.at(-1)).toBe(2026 - HEALTH_LIMITS.ageYears.max);
    expect(years).toHaveLength(HEALTH_LIMITS.ageYears.max - HEALTH_LIMITS.ageYears.min + 1);
  });
});
