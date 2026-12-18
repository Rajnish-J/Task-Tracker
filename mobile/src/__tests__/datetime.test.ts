import { clampDate, combine, futureTimeError, parseLocal, toDateString, toTimeString } from "~/lib/ui/datetime";

describe("datetime helpers", () => {
  it("formats local date and time", () => {
    const d = new Date(2026, 0, 5, 7, 3);
    expect(toDateString(d)).toBe("2026-01-05");
    expect(toTimeString(d)).toBe("07:03");
  });
  it("parses valid and rejects invalid", () => {
    expect(parseLocal("2026-02-28", "10:30")?.getMinutes()).toBe(30);
    expect(parseLocal("2026-02-30")).toBeNull();
    expect(parseLocal("2026-02-10", "25:00")).toBeNull();
  });
  it("clamps to min and max", () => {
    expect(clampDate("2026-01-01", "2026-02-01")).toBe("2026-02-01");
    expect(clampDate("2026-03-01", undefined, "2026-02-01")).toBe("2026-02-01");
    expect(clampDate("2026-01-15", "2026-01-01", "2026-02-01")).toBe("2026-01-15");
  });
  it("blocks a future time with the web's message", () => {
    const now = new Date(2026, 5, 1, 12, 0);
    expect(futureTimeError("2026-06-01", "13:00", now)).toBe("That time hasn't happened yet.");
    expect(futureTimeError("2026-06-01", "11:00", now)).toBeNull();
  });
  it("combines a date and a time", () => {
    expect(toTimeString(combine(new Date(2026, 0, 2), new Date(2000, 0, 1, 9, 45)))).toBe("09:45");
  });
});
