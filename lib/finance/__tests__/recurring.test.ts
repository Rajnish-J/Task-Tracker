import { describe, expect, it } from "vitest";

import { dueDateIn, dueOccurrences, isDueMonth, type RecurringRuleInput } from "@/lib/finance/recurring";

const rule = (extra: Partial<RecurringRuleInput> = {}): RecurringRuleInput => ({
  id: "r1",
  mode: "confirm",
  paused: false,
  dayOfMonth: 5,
  startMonth: "2026-10-01",
  endMonth: null,
  ...extra,
});

describe("dueDateIn", () => {
  it("clamps 29-31 to the month's last day", () => {
    expect(dueDateIn("2026-02", 31)).toBe("2026-02-28");
    expect(dueDateIn("2028-02", 31)).toBe("2028-02-29");
    expect(dueDateIn("2026-04", 31)).toBe("2026-04-30");
    expect(dueDateIn("2026-01", 31)).toBe("2026-01-31");
    expect(dueDateIn("2026-11", 5)).toBe("2026-11-05");
  });
});

describe("isDueMonth", () => {
  it("is due once the day has come, never before the start or after the end", () => {
    const r = rule({ startMonth: "2026-10-01", endMonth: "2026-11-01" });
    expect(isDueMonth(r, "2026-09", "2026-12-14")).toBe(false);
    expect(isDueMonth(r, "2026-10", "2026-12-14")).toBe(true);
    expect(isDueMonth(r, "2026-12", "2026-12-14")).toBe(false);
  });

  it("waits for the due day in the current month", () => {
    const r = rule({ dayOfMonth: 20 });
    expect(isDueMonth(r, "2026-12", "2026-12-19")).toBe(false);
    expect(isDueMonth(r, "2026-12", "2026-12-20")).toBe(true);
  });

  it("is never due in a future month", () => {
    expect(isDueMonth(rule(), "2027-01", "2026-12-31")).toBe(false);
  });
});

describe("dueOccurrences", () => {
  it("lists the current month once its day has come", () => {
    expect(dueOccurrences([rule({ startMonth: "2026-12-01" })], [], "2026-12-14")).toEqual([
      { ruleId: "r1", month: "2026-12", dueOn: "2026-12-05" },
    ]);
    expect(dueOccurrences([rule({ startMonth: "2026-12-01", dayOfMonth: 20 })], [], "2026-12-14")).toEqual([]);
  });

  it("lists missed past months, each on its own due day", () => {
    const due = dueOccurrences([rule()], [], "2026-12-14");
    expect(due.map((item) => item.dueOn)).toEqual(["2026-10-05", "2026-11-05", "2026-12-05"]);
  });

  it("leaves out months that were posted or skipped", () => {
    const due = dueOccurrences(
      [rule()],
      [
        { ruleId: "r1", month: "2026-10-01" },
        { ruleId: "r1", month: "2026-11-01" },
      ],
      "2026-12-14",
    );
    expect(due.map((item) => item.month)).toEqual(["2026-12"]);
  });

  it("starts after the last occurrence, so earlier gaps are not back-filled", () => {
    // A resumed rule: the last occurrence was Oct, but Nov was never recorded.
    const due = dueOccurrences([rule()], [{ ruleId: "r1", month: "2026-10-01" }], "2026-12-14");
    expect(due.map((item) => item.month)).toEqual(["2026-11", "2026-12"]);
  });

  it("produces nothing for paused or auto-mode rules", () => {
    expect(dueOccurrences([rule({ paused: true })], [], "2026-12-14")).toEqual([]);
    expect(dueOccurrences([rule({ mode: "auto" })], [], "2026-12-14")).toEqual([]);
  });

  it("stops at the end month", () => {
    const due = dueOccurrences([rule({ endMonth: "2026-11-01" })], [], "2026-12-14");
    expect(due.map((item) => item.month)).toEqual(["2026-10", "2026-11"]);
  });

  it("clamps day 31 in short months", () => {
    const due = dueOccurrences([rule({ dayOfMonth: 31, startMonth: "2027-02-01" })], [], "2027-03-31");
    expect(due.map((item) => item.dueOn)).toEqual(["2027-02-28", "2027-03-31"]);
  });

  it("orders items by due date across rules", () => {
    const due = dueOccurrences(
      [rule({ id: "b", dayOfMonth: 3, startMonth: "2026-12-01" }), rule({ id: "a", dayOfMonth: 9, startMonth: "2026-12-01" })],
      [],
      "2026-12-14",
    );
    expect(due.map((item) => item.ruleId)).toEqual(["b", "a"]);
  });

  it("does not repeat a month for one rule", () => {
    const due = dueOccurrences([rule({ startMonth: "2026-12-01" })], [{ ruleId: "other", month: "2026-12-01" }], "2026-12-14");
    expect(due).toHaveLength(1);
  });
});
