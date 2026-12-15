import { describe, expect, it } from "vitest";

import {
  dueAutoOccurrences,
  dueDateIn,
  dueOccurrences,
  isAutoRule,
  isDueMonth,
  nextDueDate,
  ordinal,
  ruleStatus,
  monthlyCommitment,
  scheduleLabel,
  startMonthFromTransaction,
  upcomingOccurrences,
  suggestRules,
  type HistoryRow,
  type RecurringRuleInput,
} from "@/lib/finance/recurring";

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

describe("ordinal and scheduleLabel", () => {
  it("writes day numbers as ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30, 31].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "30th", "31st",
    ]);
    expect(scheduleLabel(1)).toBe("Every month on the 1st");
    expect(scheduleLabel(27)).toBe("Every month on the 27th");
  });
});

describe("nextDueDate and ruleStatus", () => {
  it("is the start month's due day for a rule with no occurrences", () => {
    expect(nextDueDate(rule({ startMonth: "2026-12-01", dayOfMonth: 5 }), [])).toBe("2026-12-05");
  });

  it("moves to the month after the last occurrence, clamping the day", () => {
    const r = rule({ startMonth: "2026-01-01", dayOfMonth: 31 });
    expect(nextDueDate(r, [{ ruleId: "r1", month: "2026-01-01" }])).toBe("2026-02-28");
    expect(nextDueDate(r, [{ ruleId: "r1", month: "2026-01-01" }, { ruleId: "other", month: "2026-06-01" }])).toBe("2026-02-28");
  });

  it("keeps a missed month as the next due date", () => {
    expect(nextDueDate(rule({ startMonth: "2026-10-01" }), [])).toBe("2026-10-05");
  });

  it("has no next date when paused or past the end month", () => {
    expect(nextDueDate(rule({ paused: true }), [])).toBeNull();
    const ending = rule({ startMonth: "2026-10-01", endMonth: "2026-11-01" });
    expect(nextDueDate(ending, [{ ruleId: "r1", month: "2026-11-01" }])).toBeNull();
    expect(nextDueDate(ending, [{ ruleId: "r1", month: "2026-10-01" }])).toBe("2026-11-05");
  });

  it("reports active, paused and ended", () => {
    expect(ruleStatus(rule(), [])).toBe("active");
    expect(ruleStatus(rule({ paused: true }), [])).toBe("paused");
    expect(ruleStatus(rule({ paused: true, endMonth: "2026-10-01" }), [{ ruleId: "r1", month: "2026-10-01" }])).toBe("paused");
    expect(ruleStatus(rule({ endMonth: "2026-10-01" }), [{ ruleId: "r1", month: "2026-10-01" }])).toBe("ended");
    expect(ruleStatus(rule({ endMonth: "2026-10-01" }), [])).toBe("active");
  });
});

describe("startMonthFromTransaction", () => {
  it("starts next month for a row of this month, this month for an older row", () => {
    expect(startMonthFromTransaction("2026-12-03", "2026-12-15")).toBe("2027-01");
    expect(startMonthFromTransaction("2026-11-27", "2026-12-15")).toBe("2026-12");
    expect(startMonthFromTransaction("2025-01-10", "2026-12-15")).toBe("2026-12");
  });
});

describe("auto and confirm items", () => {
  const auto = (extra: Partial<RecurringRuleInput> = {}) => rule({ id: "a1", mode: "auto", startMonth: "2026-11-01", ...extra });

  it("splits rules by mode, each rule in exactly one list", () => {
    const rules = [rule({ startMonth: "2026-12-01" }), auto({ startMonth: "2026-12-01" })];
    expect(dueOccurrences(rules, [], "2026-12-14").map((i) => i.ruleId)).toEqual(["r1"]);
    expect(dueAutoOccurrences(rules, [], "2026-12-14").map((i) => i.ruleId)).toEqual(["a1"]);
  });

  it("lists missed auto months, oldest first, dated on their due day", () => {
    expect(dueAutoOccurrences([auto()], [], "2026-12-14")).toEqual([
      { ruleId: "a1", month: "2026-11", dueOn: "2026-11-05" },
      { ruleId: "a1", month: "2026-12", dueOn: "2026-12-05" },
    ]);
  });

  it("skips handled months and paused or ended rules", () => {
    expect(dueAutoOccurrences([auto()], [{ ruleId: "a1", month: "2026-11-01" }], "2026-12-14")).toEqual([
      { ruleId: "a1", month: "2026-12", dueOn: "2026-12-05" },
    ]);
    expect(dueAutoOccurrences([auto({ paused: true })], [], "2026-12-14")).toEqual([]);
    expect(dueAutoOccurrences([auto({ endMonth: "2026-11-01" })], [], "2026-12-14")).toHaveLength(1);
  });

  it("turns an auto rule on an archived account into a due item to confirm", () => {
    const archived = auto({ accountArchived: true });
    expect(isAutoRule(archived)).toBe(false);
    expect(isAutoRule(auto())).toBe(true);
    expect(dueAutoOccurrences([archived], [], "2026-12-14")).toEqual([]);
    expect(dueOccurrences([archived], [], "2026-12-14").map((i) => i.month)).toEqual(["2026-11", "2026-12"]);
  });
});

describe("upcomingOccurrences", () => {
  const rules = [
    rule({ id: "a", dayOfMonth: 20, startMonth: "2026-10-01" }),
    rule({ id: "b", dayOfMonth: 3, startMonth: "2026-10-01", mode: "auto" }),
    rule({ id: "c", dayOfMonth: 10, startMonth: "2026-10-01", paused: true }),
    rule({ id: "d", dayOfMonth: 31, startMonth: "2027-02-01" }),
  ];

  it("lists what falls due in the next 30 days, soonest first, across the month end", () => {
    expect(upcomingOccurrences(rules, [], "2026-12-15").map((i) => `${i.ruleId} ${i.dueOn}`)).toEqual([
      "a 2026-12-20",
      "b 2027-01-03",
    ]);
  });

  it("leaves out today, handled months, paused rules and rules not started", () => {
    expect(upcomingOccurrences(rules, [{ ruleId: "a", month: "2026-12-01" }], "2026-12-20").map((i) => i.ruleId)).toEqual(["b"]);
    expect(upcomingOccurrences([rule({ endMonth: "2026-12-01", dayOfMonth: 28 })], [], "2026-12-15")).toHaveLength(1);
    expect(upcomingOccurrences([rule({ endMonth: "2026-11-01", dayOfMonth: 28 })], [], "2026-12-15")).toEqual([]);
  });
});

describe("monthlyCommitment", () => {
  it("sums active income and expense rules and ignores transfers, paused and ended", () => {
    expect(
      monthlyCommitment([
        { kind: "income", amountMinor: 50_000_00, status: "active" },
        { kind: "expense", amountMinor: 9_000_00, status: "active" },
        { kind: "expense", amountMinor: 119_00, status: "active" },
        { kind: "transfer", amountMinor: 1_000_00, status: "active" },
        { kind: "expense", amountMinor: 500_00, status: "paused" },
        { kind: "income", amountMinor: 100_00, status: "ended" },
      ]),
    ).toEqual({ incomeMinor: 50_000_00, expenseMinor: 9_119_00 });
  });
});

describe("suggestRules", () => {
  const norm = (value: string) => value.trim().toLowerCase();
  const row = (occurredOn: string, extra: Partial<HistoryRow> = {}): HistoryRow => ({
    kind: "expense",
    amountMinor: 119_00,
    occurredOn,
    description: "Spotify",
    accountId: "bank",
    categoryId: "music",
    subcategoryId: null,
    ...extra,
  });
  const today = "2026-12-15";

  it("suggests a payment seen in 3 of the last 6 months, with the median amount and typical day", () => {
    const history = [row("2026-10-27"), row("2026-11-26", { amountMinor: 129_00 }), row("2026-12-28", { amountMinor: 119_00 })];
    expect(suggestRules(history, [], today, norm)).toEqual([
      {
        key: "expense|music|spotify",
        kind: "expense",
        description: "Spotify",
        accountId: "bank",
        categoryId: "music",
        subcategoryId: null,
        amountMinor: 119_00,
        dayOfMonth: 27,
        monthsSeen: 3,
        windowMonths: 6,
      },
    ]);
  });

  it("needs 3 months: two, or three rows in one month, are not enough", () => {
    expect(suggestRules([row("2026-11-27"), row("2026-12-27")], [], today, norm)).toEqual([]);
    expect(suggestRules([row("2026-12-01"), row("2026-12-10"), row("2026-12-20")], [], today, norm)).toEqual([]);
  });

  it("ignores rows older than six months", () => {
    expect(suggestRules([row("2026-06-27"), row("2026-07-27"), row("2026-12-27")], [], today, norm)).toEqual([]);
    expect(suggestRules([row("2026-07-27"), row("2026-09-27"), row("2026-12-27")], [], today, norm)).toHaveLength(1);
  });

  it("rejects an amount that varies by more than 20% and a day that moves by more than 7", () => {
    const varying = [row("2026-10-27"), row("2026-11-27", { amountMinor: 160_00 }), row("2026-12-27")];
    expect(suggestRules(varying, [], today, norm)).toEqual([]);
    const edge = [row("2026-10-27"), row("2026-11-27", { amountMinor: 142_00 }), row("2026-12-27")];
    expect(suggestRules(edge, [], today, norm)).toHaveLength(1);
    const moving = [row("2026-10-20"), row("2026-11-27"), row("2026-12-28")];
    expect(suggestRules(moving, [], today, norm)).toEqual([]);
    const near = [row("2026-10-21"), row("2026-11-27"), row("2026-12-28")];
    expect(suggestRules(near, [], today, norm)).toHaveLength(1);
  });

  it("groups by normalised description and category, and skips transfers and undescribed rows", () => {
    const history = [
      row("2026-10-27", { description: "Spotify " }),
      row("2026-11-27", { description: "spotify" }),
      row("2026-12-27", { categoryId: "other" }),
      row("2026-10-05", { kind: "transfer", description: "Move" }),
      row("2026-11-05", { description: null }),
    ];
    expect(suggestRules(history, [], today, norm)).toEqual([]);
  });

  it("doesn't suggest what a rule already covers, and orders by months seen", () => {
    const history = [
      row("2026-10-27"), row("2026-11-27"), row("2026-12-27"),
      row("2026-08-01", { description: "Salary", categoryId: "pay", kind: "income", amountMinor: 50_000_00 }),
      row("2026-09-01", { description: "Salary", categoryId: "pay", kind: "income", amountMinor: 50_000_00 }),
      row("2026-10-01", { description: "Salary", categoryId: "pay", kind: "income", amountMinor: 50_000_00 }),
      row("2026-11-01", { description: "Salary", categoryId: "pay", kind: "income", amountMinor: 50_000_00 }),
    ];
    expect(suggestRules(history, [], today, norm).map((s) => s.description)).toEqual(["Salary", "Spotify"]);
    expect(
      suggestRules(history, [{ kind: "expense", description: " SPOTIFY", categoryId: "music" }], today, norm).map((s) => s.description),
    ).toEqual(["Salary"]);
  });
});
