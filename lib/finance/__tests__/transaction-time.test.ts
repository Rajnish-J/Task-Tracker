import { describe, expect, it } from "vitest";

import { latestTimeToday, nextOccurredAt, occurredTimeOf, toOccurredAt } from "@/lib/finance/transaction-time";

const stored = new Date("2026-12-10T16:35:42.000Z");
const iso = (value: Date | null) => value?.toISOString() ?? null;

describe("transaction time", () => {
  it("round-trips the wall clock, like an imported row", () => {
    expect(iso(toOccurredAt("2026-12-10", "00:05"))).toBe("2026-12-10T00:05:00.000Z");
    expect(occurredTimeOf(toOccurredAt("2026-12-10", "23:59"))).toBe("23:59");
    expect(occurredTimeOf(null)).toBeNull();
  });

  it("keeps the stored time when none is sent or it is unchanged", () => {
    expect(iso(nextOccurredAt(stored, "2026-12-10", undefined))).toBe(iso(stored));
    expect(iso(nextOccurredAt(stored, "2026-12-10", "16:35"))).toBe(iso(stored));
    expect(nextOccurredAt(null, "2026-12-10", undefined)).toBeNull();
  });

  it("moves with the date, changes and clears", () => {
    expect(iso(nextOccurredAt(stored, "2026-12-08", undefined))).toBe("2026-12-08T16:35:42.000Z");
    expect(iso(nextOccurredAt(stored, "2026-12-10", "09:00"))).toBe("2026-12-10T09:00:00.000Z");
    expect(iso(nextOccurredAt(null, "2026-12-10", "09:00"))).toBe("2026-12-10T09:00:00.000Z");
    expect(nextOccurredAt(stored, "2026-12-10", "")).toBeNull();
  });

  it("allows a minute of slack without wrapping past midnight", () => {
    const zone = "Asia/Kolkata";
    expect(latestTimeToday("2026-12-14", zone, new Date("2026-12-14T04:30:00Z"))).toBe("10:01");
    expect(latestTimeToday("2026-12-14", zone, new Date("2026-12-14T18:29:30Z"))).toBe("23:59");
    expect(latestTimeToday("2026-12-14", null)).toBeUndefined();
  });
});
