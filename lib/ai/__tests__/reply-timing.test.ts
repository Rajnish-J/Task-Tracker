import { describe, expect, it } from "vitest";

import { createReplyTiming } from "@/lib/ai/reply-timing";
import { addTrip, countTrips } from "@/lib/db/trips";

describe("the line logged for a reply", () => {
  it("says where the time went and how many queries it took", () => {
    let clock = 1_000;
    countTrips((trips) => {
      const timing = createReplyTiming(trips, () => clock);
      addTrip();
      clock += 40;
      timing.mark("auth");
      clock += 60;
      timing.mark("load");
      clock += 500;
      timing.mark("firstWord");
      clock += 200;
      timing.mark("firstWord");
      timing.action("save_task", 150);
      timing.waiting();
      clock += 4_000;
      timing.waited();
      addTrip();

      expect(JSON.parse(timing.line({ turnId: "t1", model: "m", status: "done" }))).toEqual({
        event: "chat_reply",
        turnId: "t1",
        model: "m",
        status: "done",
        region: null,
        authMs: 40,
        loadMs: 100,
        firstEventMs: null,
        firstWordMs: 600,
        actions: [{ name: "save_task", atMs: 650, ms: 150 }],
        waitMs: 4_000,
        totalMs: 4_800,
        queries: 2,
      });
    });
  });

  it("counts a wait that the reply ended in", () => {
    let clock = 0;
    const timing = createReplyTiming(() => 0, () => clock);
    timing.waiting();
    clock = 700;
    expect(timing.times()).toMatchObject({ waitMs: 700, totalMs: 700 });
  });

  it("counts each request on its own, and nothing outside one", () => {
    addTrip();
    countTrips((trips) => expect(trips()).toBe(0));
  });
});
