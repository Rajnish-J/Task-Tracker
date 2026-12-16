import { describe, expect, it } from "vitest";

import { isTimeOfDay, timeOfDayIn, zonedInstant } from "@/lib/health/dates";
import { FUTURE_TIME_MESSAGE, resolveLoggedAt } from "@/lib/health/log-time";

describe("isTimeOfDay", () => {
  it("accepts 24-hour HH:mm only", () => {
    expect(isTimeOfDay("00:00")).toBe(true);
    expect(isTimeOfDay("23:59")).toBe(true);
    expect(isTimeOfDay("24:00")).toBe(false);
    expect(isTimeOfDay("8:30")).toBe(false);
    expect(isTimeOfDay("08:60")).toBe(false);
    expect(isTimeOfDay(830)).toBe(false);
  });
});

describe("zonedInstant", () => {
  it("reads the wall clock in the given zone", () => {
    expect(zonedInstant("2026-12-16", "08:00", "Asia/Kolkata").toISOString()).toBe("2026-12-16T02:30:00.000Z");
    expect(zonedInstant("2026-12-16", "08:00", "UTC").toISOString()).toBe("2026-12-16T08:00:00.000Z");
    expect(zonedInstant("2026-07-01", "08:00", "America/New_York").toISOString()).toBe("2026-07-01T12:00:00.000Z");
    expect(zonedInstant("2026-01-01", "08:00", "America/New_York").toISOString()).toBe("2026-01-01T13:00:00.000Z");
  });

  it("crosses the UTC day when the zone is far ahead", () => {
    expect(zonedInstant("2026-12-16", "05:00", "Pacific/Auckland").toISOString()).toBe("2026-12-15T16:00:00.000Z");
  });

  it("round-trips through timeOfDayIn", () => {
    const instant = zonedInstant("2026-03-08", "13:45", "Asia/Kolkata");
    expect(timeOfDayIn(instant, "Asia/Kolkata")).toBe("13:45");
  });

  it("rejects bad input", () => {
    expect(() => zonedInstant("2026-02-30", "08:00", "UTC")).toThrow(RangeError);
    expect(() => zonedInstant("2026-02-01", "25:00", "UTC")).toThrow(RangeError);
  });
});

describe("resolveLoggedAt", () => {
  const tz = "Asia/Kolkata";
  const now = new Date("2026-12-16T06:00:00.000Z"); // 11:30 in Kolkata
  const today = "2026-12-16";

  it("means now when today has no time", () => {
    expect(resolveLoggedAt({ logDate: today, today, timeZone: tz, now })).toEqual({ ok: true, loggedAt: null });
    expect(resolveLoggedAt({ logDate: today, time: "", today, timeZone: tz, now })).toEqual({ ok: true, loggedAt: null });
  });

  it("puts a back-dated log with no time at noon", () => {
    const result = resolveLoggedAt({ logDate: "2026-12-15", today, timeZone: tz, now });
    expect(result).toEqual({ ok: true, loggedAt: new Date("2026-12-15T06:30:00.000Z") });
  });

  it("uses an earlier time today", () => {
    const result = resolveLoggedAt({ logDate: today, time: "08:00", today, timeZone: tz, now });
    expect(result).toEqual({ ok: true, loggedAt: new Date("2026-12-16T02:30:00.000Z") });
  });

  it("allows any time on a past day", () => {
    const result = resolveLoggedAt({ logDate: "2026-12-15", time: "23:30", today, timeZone: tz, now });
    expect(result.ok).toBe(true);
  });

  it("rejects a later time today", () => {
    expect(resolveLoggedAt({ logDate: today, time: "12:00", today, timeZone: tz, now })).toEqual({
      ok: false,
      message: FUTURE_TIME_MESSAGE,
    });
  });

  it("allows a minute of clock skew", () => {
    expect(resolveLoggedAt({ logDate: today, time: "11:31", today, timeZone: tz, now }).ok).toBe(true);
  });

  it("rejects a malformed time", () => {
    expect(resolveLoggedAt({ logDate: today, time: "8am", today, timeZone: tz, now }).ok).toBe(false);
  });
});
