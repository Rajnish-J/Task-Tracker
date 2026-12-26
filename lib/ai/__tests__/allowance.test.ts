import { afterEach, describe, expect, it, vi } from "vitest";

import { dailyLimit, runningLow, usageDay, usedUpMessage } from "@/lib/ai/allowance";

const now = new Date("2026-12-25T21:30:00Z");

afterEach(() => vi.unstubAllEnvs());

describe("the daily allowance", () => {
  it("is off unless a limit is set", () => {
    for (const value of ["", "0", "-3", "many"]) {
      vi.stubEnv("CHAT_DAILY_LIMIT", value);
      expect(dailyLimit()).toBe(0);
    }
    vi.stubEnv("CHAT_DAILY_LIMIT", "50");
    expect(dailyLimit()).toBe(50);
    expect(runningLow(1_000, 0, now)).toBeNull();
  });

  it("says what is left only when it is running low", () => {
    expect(runningLow(44, 50, now)).toBeNull();
    expect(runningLow(45, 50, now)).toEqual({ remaining: 5, resetsAt: "2026-12-26T00:00:00.000Z" });
  });

  it("says when it resets", () => {
    expect(usageDay(now)).toBe("2026-12-25");
    expect(usedUpMessage(50, now)).toBe(
      "You have used today's 50 messages. The allowance resets in 2 h 30 min, at midnight UTC.",
    );
  });
});
