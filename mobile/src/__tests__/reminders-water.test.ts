import { at } from "~/lib/reminders/plan";
import { waterReminders } from "~/lib/reminders/water";

const settings = { enabled: true, start: "09:00", end: "21:00", everyHours: 2 };
const now = at("2026-11-30", "08:00");

describe("water reminders", () => {
  it("repeats inside the set hours for three days, across a month end", () => {
    const out = waterReminders(settings, false, now);
    expect(out).toHaveLength(21);
    expect(out[0].id).toBe("water:2026-11-30:09:00");
    expect(out.at(-1)?.id).toBe("water:2026-12-02:21:00");
  });

  it("stops for the day once the goal is met", () => {
    const out = waterReminders(settings, true, now);
    expect(out).toHaveLength(14);
    expect(out[0].id).toBe("water:2026-12-01:09:00");
  });
});
