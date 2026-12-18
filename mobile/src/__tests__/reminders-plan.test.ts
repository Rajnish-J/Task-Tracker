import { afterQuietHours, at, finalize, MAX_SCHEDULED, type Reminder } from "~/lib/reminders/plan";

const now = at("2026-11-10", "12:00");
const off = { enabled: false, start: "22:00", end: "07:00" };
const on = { ...off, enabled: true };
const reminder = (id: string, date: string, time: string, kind: Reminder["kind"] = "tasks"): Reminder => ({
  id, kind, at: at(date, time), title: "t", body: "b", data: { url: "/" },
});

describe("reminder plan", () => {
  it("drops past and far-off reminders and sorts by time", () => {
    const out = finalize(
      [reminder("b", "2026-11-12", "09:00"), reminder("past", "2026-11-10", "09:00"), reminder("a", "2026-11-11", "09:00"), reminder("far", "2026-12-20", "09:00")],
      off,
      now,
    );
    expect(out.map((r) => r.id)).toEqual(["a", "b"]);
  });

  it("waits for quiet hours to end, across midnight", () => {
    expect(afterQuietHours(at("2026-11-11", "23:30"), on)).toEqual(at("2026-11-12", "07:00"));
    expect(afterQuietHours(at("2026-11-11", "06:00"), on)).toEqual(at("2026-11-11", "07:00"));
    expect(afterQuietHours(at("2026-11-11", "07:00"), on)).toEqual(at("2026-11-11", "07:00"));
  });

  it("delays tasks but drops water in quiet hours", () => {
    const out = finalize([reminder("t", "2026-11-11", "23:00"), reminder("w", "2026-11-11", "23:00", "water")], on, now);
    expect(out.map((r) => r.id)).toEqual(["t"]);
  });

  it("keeps only the soonest ones", () => {
    const many = Array.from({ length: MAX_SCHEDULED + 5 }, (_, i) => reminder(`r${i}`, "2026-11-11", "09:00"));
    expect(finalize(many, off, now)).toHaveLength(MAX_SCHEDULED);
  });
});
