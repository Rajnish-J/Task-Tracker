import * as Notifications from "expo-notifications";

import { at } from "~/lib/reminders/plan";
import { loadPlan } from "~/lib/reminders/sources";
import { cancelReminders, syncReminders } from "~/lib/reminders/sync";

jest.mock("~/lib/reminders/sources", () => ({ loadPlan: jest.fn() }));

const now = () => at("2026-11-10", "08:00");
const due = { id: "tasks:1", kind: "tasks" as const, at: at("2026-11-10", "09:00"), title: "t", body: "b", data: { url: "/" } };
const plan = (load: () => Promise<(typeof due)[]>) =>
  jest.mocked(loadPlan).mockResolvedValue({
    quiet: { enabled: false, start: "22:00", end: "07:00" },
    sources: [{ kind: "tasks", load }, { kind: "water", load: () => Promise.reject(new Error("down")) }],
  });
const stored = (ids: string[]) =>
  jest.mocked(Notifications.getAllScheduledNotificationsAsync).mockResolvedValue(ids.map((identifier) => ({ identifier })) as never);

describe("reminder sync", () => {
  beforeEach(() => jest.clearAllMocks());

  it("replaces the kinds that loaded and leaves a failed kind alone", async () => {
    plan(async () => [due]);
    stored(["tasks:old", "water:old"]);
    await syncReminders(now);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledTimes(1);
    expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith("tasks:old");
    expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({ identifier: "tasks:1" }));
  });

  it("keeps the schedule when the settings can't be read", async () => {
    jest.mocked(loadPlan).mockRejectedValue(new Error("offline"));
    await syncReminders(now);
    expect(Notifications.cancelScheduledNotificationAsync).not.toHaveBeenCalled();
  });

  it("schedules nothing from a sync that sign-out overtook", async () => {
    plan(async () => [due]);
    const running = syncReminders(now);
    await cancelReminders();
    await running;
    expect(Notifications.scheduleNotificationAsync).not.toHaveBeenCalled();
    expect(Notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalled();
  });
});
