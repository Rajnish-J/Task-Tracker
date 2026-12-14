// Recurring due items (spec 9 FT-RECUR-02, the confirm-mode read side). Pure:
// the SQL layer hands it the rules and their occurrence months, and it
// returns what is due as of `today`. Nothing is written until the user posts
// or skips an item; the (ruleId, month) unique occurrence makes either
// action idempotent.
//
// Due months for a rule: from max(startMonth, the month after its last
// occurrence) to the current month (or endMonth, if earlier), where the due
// day has come and there is no occurrence yet. Missed past months are due
// too, each dated on its own due day. A due day of 29–31 clamps to the
// month's last day.

import { addMonths, compareMonths, currentMonth, monthBounds, type MonthKey } from "@/lib/finance/month";

export type RecurringRuleInput = {
  id: string;
  mode: string;
  paused: boolean;
  dayOfMonth: number;
  // First-of-month dates, "YYYY-MM-01".
  startMonth: string;
  endMonth: string | null;
};

export type OccurrenceInput = { ruleId: string; month: string };

export type DueItem = { ruleId: string; month: MonthKey; dueOn: string };

const toMonthKey = (firstOfMonth: string) => firstOfMonth.slice(0, 7) as MonthKey;

// The rule's due date in `month`: its day of month, clamped to the month's
// length (31 → 28 Feb).
export function dueDateIn(month: MonthKey, dayOfMonth: number): string {
  const lastDay = Number(monthBounds(month).to.slice(8));
  const day = Math.min(Math.max(dayOfMonth, 1), lastDay);
  return `${month}-${String(day).padStart(2, "0")}`;
}

// Whether `month` is one the rule may post in (inside its start/end and not
// after the current month, and its due day has come).
export function isDueMonth(rule: Pick<RecurringRuleInput, "dayOfMonth" | "startMonth" | "endMonth">, month: MonthKey, today: string): boolean {
  if (compareMonths(month, toMonthKey(rule.startMonth)) < 0) return false;
  if (rule.endMonth !== null && compareMonths(month, toMonthKey(rule.endMonth)) > 0) return false;
  if (compareMonths(month, currentMonth(today)) > 0) return false;
  return dueDateIn(month, rule.dayOfMonth) <= today;
}

// Confirm-mode items that are due as of `today`, oldest first. Paused rules
// produce nothing; auto-mode rules are posted by spec 9's generator.
export function dueOccurrences(
  rules: readonly RecurringRuleInput[],
  occurrences: readonly OccurrenceInput[],
  today: string,
): DueItem[] {
  const taken = new Set<string>();
  const lastByRule = new Map<string, MonthKey>();
  for (const occurrence of occurrences) {
    const month = toMonthKey(occurrence.month);
    taken.add(`${occurrence.ruleId}|${month}`);
    const last = lastByRule.get(occurrence.ruleId);
    if (!last || compareMonths(month, last) > 0) lastByRule.set(occurrence.ruleId, month);
  }

  const thisMonth = currentMonth(today);
  const due: DueItem[] = [];
  for (const rule of rules) {
    if (rule.mode !== "confirm" || rule.paused) continue;
    const start = toMonthKey(rule.startMonth);
    const last = lastByRule.get(rule.id);
    let month = last && compareMonths(addMonths(last, 1), start) > 0 ? addMonths(last, 1) : start;
    const end =
      rule.endMonth !== null && compareMonths(toMonthKey(rule.endMonth), thisMonth) < 0
        ? toMonthKey(rule.endMonth)
        : thisMonth;
    for (; compareMonths(month, end) <= 0; month = addMonths(month, 1)) {
      if (taken.has(`${rule.id}|${month}`) || !isDueMonth(rule, month, today)) continue;
      due.push({ ruleId: rule.id, month, dueOn: dueDateIn(month, rule.dayOfMonth) });
    }
  }
  return due.sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : a.ruleId < b.ruleId ? -1 : 1));
}
