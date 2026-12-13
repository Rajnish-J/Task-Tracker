import { describe, expect, it } from "vitest";

import {
  addDaysIso,
  daysBetween,
  eachDayIso,
  formatIsoDate,
  isIsoDate,
  isValidTimeZone,
  rangeBounds,
  todayIso,
} from "@/lib/health/dates";

describe("calendar helpers", () => {
  it("validates real calendar days", () => {
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-1-01")).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });

  it("adds days across months, years and DST changes", () => {
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDaysIso("2026-03-28", 2)).toBe("2026-03-30"); // EU DST weekend
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2); // US DST weekend
  });

  it("builds inclusive range bounds ending today", () => {
    expect(rangeBounds("1d", "2026-12-12")).toEqual({ from: "2026-12-12", to: "2026-12-12", days: 1 });
    expect(rangeBounds("7d", "2026-12-12")).toEqual({ from: "2026-12-06", to: "2026-12-12", days: 7 });
    expect(eachDayIso("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("resolves today in the user's timezone", () => {
    const now = new Date("2026-12-12T20:00:00Z");
    expect(todayIso("Asia/Kolkata", now)).toBe("2026-12-13");
    expect(todayIso("America/Los_Angeles", now)).toBe("2026-12-12");
    expect(todayIso("UTC", now)).toBe("2026-12-12");
    expect(isValidTimeZone("Not/AZone")).toBe(false);
  });

  it("formats without shifting the day", () => {
    expect(formatIsoDate("2026-01-01")).toBe("Jan 1");
    expect(formatIsoDate("2026-01-01", { withYear: true })).toBe("Jan 1, 2026");
  });
});
