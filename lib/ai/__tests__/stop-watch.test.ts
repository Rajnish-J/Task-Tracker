import { afterEach, describe, expect, it, vi } from "vitest";

import { watchStop } from "@/lib/ai/stop-watch";

afterEach(() => vi.useRealTimers());

describe("watchStop", () => {
  it("aborts once a stop is requested, riding out a failed read", async () => {
    vi.useFakeTimers();
    const answers = [
      () => Promise.reject(new Error("down")),
      async () => false,
      async () => true,
    ];
    const read = vi.fn(() => answers.shift()!());
    const abort = new AbortController();
    const watch = watchStop(read, abort, 100);
    await vi.advanceTimersByTimeAsync(200);
    expect(abort.signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(abort.signal.aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(500);
    expect(read).toHaveBeenCalledTimes(3);
    watch.end();
  });

  it("stops reading when the reply ends", async () => {
    vi.useFakeTimers();
    const read = vi.fn(async () => false);
    watchStop(read, new AbortController(), 100).end();
    await vi.advanceTimersByTimeAsync(500);
    expect(read).not.toHaveBeenCalled();
  });
});
