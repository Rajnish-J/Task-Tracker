// Recurring due items (spec 9 FT-RECUR-02). Pure:
// the SQL layer hands it the rules and their occurrence months, and it
// returns what is due as of `today`. Confirm items are written only when the
// user posts or skips them; auto items are posted by generateAutoOccurrencesCore.
// The (ruleId, month) unique occurrence makes every one of these idempotent.
//
// Due months for a rule: from max(startMonth, the month after its last
// occurrence) to the current month (or endMonth, if earlier), where the due
// day has come and there is no occurrence yet. Missed past months are due
// too, each dated on its own due day. A due day of 29–31 clamps to the
// month's last day.

import { addMonths, compareMonths, currentMonth, monthBounds, type MonthKey } from "@/lib/finance/month";
import { addDaysIso } from "@/lib/health/dates";

export type RecurringRuleInput = {
  id: string;
  mode: string;
  paused: boolean;
  dayOfMonth: number;
  // First-of-month dates, "YYYY-MM-01".
  startMonth: string;
  endMonth: string | null;
  // The rule's account (or transfer target) is archived: an auto rule then
  // waits for confirmation instead of failing silently.
  accountArchived?: boolean;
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

// Whether the rule posts itself. An auto rule whose account is archived is
// treated as confirm, so it shows up as due rather than failing.
export function isAutoRule(rule: Pick<RecurringRuleInput, "mode" | "accountArchived">): boolean {
  return rule.mode === "auto" && !rule.accountArchived;
}

function dueFor(
  rules: readonly RecurringRuleInput[],
  occurrences: readonly OccurrenceInput[],
  today: string,
  auto: boolean,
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
    if (isAutoRule(rule) !== auto || rule.paused) continue;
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

// Items for the user to confirm, as of `today`, oldest first: confirm-mode
// rules, plus auto rules whose account is archived. Paused rules produce
// nothing.
export function dueOccurrences(
  rules: readonly RecurringRuleInput[],
  occurrences: readonly OccurrenceInput[],
  today: string,
): DueItem[] {
  return dueFor(rules, occurrences, today, false);
}

// Items an auto rule posts by itself as of `today`, oldest first.
export function dueAutoOccurrences(
  rules: readonly RecurringRuleInput[],
  occurrences: readonly OccurrenceInput[],
  today: string,
): DueItem[] {
  return dueFor(rules, occurrences, today, true);
}

// ---------------------------------------------------------------------------
// Rule display (spec 9 FT-RECUR-01)
// ---------------------------------------------------------------------------

export type RuleStatus = "active" | "paused" | "ended";

// "1st", "2nd", "3rd", "11th", "22nd".
export function ordinal(n: number): string {
  const lastTwo = n % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[n % 10] ?? "th"}`;
}

// "Every month on the 1st".
export function scheduleLabel(dayOfMonth: number): string {
  return `Every month on the ${ordinal(dayOfMonth)}`;
}

// The earliest month the rule has not handled yet: its start, or the month
// after its last occurrence if later. Null once that is past the end month.
function firstOpenMonth(
  rule: Pick<RecurringRuleInput, "id" | "startMonth" | "endMonth">,
  occurrences: readonly OccurrenceInput[],
): MonthKey | null {
  let month = toMonthKey(rule.startMonth);
  for (const occurrence of occurrences) {
    if (occurrence.ruleId !== rule.id) continue;
    const next = addMonths(toMonthKey(occurrence.month), 1);
    if (compareMonths(next, month) > 0) month = next;
  }
  if (rule.endMonth !== null && compareMonths(month, toMonthKey(rule.endMonth)) > 0) return null;
  return month;
}

// When the rule is next due: its first unhandled month, dated on the due day
// (a past date means that month was missed). Null for a paused or ended rule.
export function nextDueDate(
  rule: Pick<RecurringRuleInput, "id" | "paused" | "dayOfMonth" | "startMonth" | "endMonth">,
  occurrences: readonly OccurrenceInput[],
): string | null {
  if (rule.paused) return null;
  const month = firstOpenMonth(rule, occurrences);
  return month === null ? null : dueDateIn(month, rule.dayOfMonth);
}

// Paused wins; a rule is ended once every month up to its end month is handled.
export function ruleStatus(
  rule: Pick<RecurringRuleInput, "id" | "paused" | "startMonth" | "endMonth">,
  occurrences: readonly OccurrenceInput[],
): RuleStatus {
  if (rule.paused) return "paused";
  return firstOpenMonth(rule, occurrences) === null ? "ended" : "active";
}

// Where a rule made from a transaction should start: the month after it when
// that month has not begun, otherwise the current month, so "Make recurring"
// on an old row doesn't list every month since as missed.
export function startMonthFromTransaction(occurredOn: string, today: string): MonthKey {
  const month = occurredOn.slice(0, 7) as MonthKey;
  const thisMonth = currentMonth(today);
  return compareMonths(month, thisMonth) >= 0 ? addMonths(month, 1) : thisMonth;
}

// ---------------------------------------------------------------------------
// The Recurring page (spec 9 FT-RECUR-03)
// ---------------------------------------------------------------------------

// Items that fall due after `today` and up to `days` days ahead, soonest
// first, for the read-only "Upcoming" list. Every mode is listed (an auto rule
// will post itself on its day); paused rules and handled months are not.
export function upcomingOccurrences(
  rules: readonly RecurringRuleInput[],
  occurrences: readonly OccurrenceInput[],
  today: string,
  days = 30,
): DueItem[] {
  const horizon = addDaysIso(today, days);
  const taken = new Set(occurrences.map((o) => `${o.ruleId}|${toMonthKey(o.month)}`));
  const last = currentMonth(horizon);
  const upcoming: DueItem[] = [];
  for (const rule of rules) {
    if (rule.paused) continue;
    const start = toMonthKey(rule.startMonth);
    for (let month = currentMonth(today); compareMonths(month, last) <= 0; month = addMonths(month, 1)) {
      if (compareMonths(month, start) < 0) continue;
      if (rule.endMonth !== null && compareMonths(month, toMonthKey(rule.endMonth)) > 0) continue;
      const dueOn = dueDateIn(month, rule.dayOfMonth);
      if (dueOn <= today || dueOn > horizon || taken.has(`${rule.id}|${month}`)) continue;
      upcoming.push({ ruleId: rule.id, month, dueOn });
    }
  }
  return upcoming.sort((a, b) => (a.dueOn < b.dueOn ? -1 : a.dueOn > b.dueOn ? 1 : a.ruleId < b.ruleId ? -1 : 1));
}

// What the active rules move in a month: income in, expenses out. Transfers
// don't count, and neither do paused or ended rules.
export function monthlyCommitment(
  rules: readonly { kind: string; amountMinor: number; status: RuleStatus }[],
): { incomeMinor: number; expenseMinor: number } {
  let incomeMinor = 0;
  let expenseMinor = 0;
  for (const rule of rules) {
    if (rule.status !== "active") continue;
    if (rule.kind === "income") incomeMinor += rule.amountMinor;
    else if (rule.kind === "expense") expenseMinor += rule.amountMinor;
  }
  return { incomeMinor, expenseMinor };
}

// ---------------------------------------------------------------------------
// Suggestions from history (spec 9 FT-RECUR-04)
// ---------------------------------------------------------------------------

export const SUGGESTION_WINDOW_MONTHS = 6;
const SUGGESTION_MIN_MONTHS = 3;
const SUGGESTION_MAX_VARIANCE = 0.2;
const SUGGESTION_MAX_DAY_SPREAD = 7;

export type HistoryRow = {
  kind: string;
  amountMinor: number;
  occurredOn: string;
  description: string | null;
  accountId: string;
  categoryId: string | null;
  subcategoryId: string | null;
};

export type RuleSuggestion = {
  // Stable across visits, for remembering a dismissal.
  key: string;
  kind: "income" | "expense";
  description: string;
  accountId: string;
  categoryId: string;
  subcategoryId: string | null;
  amountMinor: number;
  dayOfMonth: number;
  monthsSeen: number;
  windowMonths: number;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

// Likely recurring payments in the last six months: the same description and
// category in at least 3 of them, an amount within 20% (spread over the
// median) and a day of month within 7 days. Existing rules (same description
// and category) are not suggested again. `normalize` makes "Spotify " and
// "spotify" one group.
export function suggestRules(
  history: readonly HistoryRow[],
  existingRules: readonly { kind: string; description: string | null; categoryId: string | null }[],
  today: string,
  normalize: (value: string) => string,
): RuleSuggestion[] {
  const thisMonth = currentMonth(today);
  const earliest = addMonths(thisMonth, -(SUGGESTION_WINDOW_MONTHS - 1));
  const covered = new Set(
    existingRules.map((rule) => `${rule.kind}|${rule.categoryId ?? ""}|${normalize(rule.description ?? "")}`),
  );

  // group key → month → that month's latest row
  const groups = new Map<string, Map<MonthKey, HistoryRow>>();
  for (const row of history) {
    if ((row.kind !== "income" && row.kind !== "expense") || !row.categoryId) continue;
    const description = normalize(row.description ?? "");
    const month = row.occurredOn.slice(0, 7) as MonthKey;
    if (!description || compareMonths(month, earliest) < 0 || compareMonths(month, thisMonth) > 0) continue;
    const key = `${row.kind}|${row.categoryId}|${description}`;
    if (covered.has(key)) continue;
    const months = groups.get(key) ?? new Map<MonthKey, HistoryRow>();
    const kept = months.get(month);
    if (!kept || row.occurredOn > kept.occurredOn) months.set(month, row);
    groups.set(key, months);
  }

  const suggestions: RuleSuggestion[] = [];
  for (const [key, months] of groups) {
    if (months.size < SUGGESTION_MIN_MONTHS) continue;
    const rows = [...months.values()];
    const amounts = rows.map((row) => row.amountMinor);
    const mid = median(amounts);
    if ((Math.max(...amounts) - Math.min(...amounts)) / mid > SUGGESTION_MAX_VARIANCE) continue;
    const days = rows.map((row) => Number(row.occurredOn.slice(8)));
    if (Math.max(...days) - Math.min(...days) > SUGGESTION_MAX_DAY_SPREAD) continue;
    const latest = rows.reduce((a, b) => (b.occurredOn > a.occurredOn ? b : a));
    suggestions.push({
      key,
      kind: latest.kind as "income" | "expense",
      description: latest.description!.trim(),
      accountId: latest.accountId,
      categoryId: latest.categoryId!,
      subcategoryId: latest.subcategoryId,
      amountMinor: mid,
      dayOfMonth: median(days),
      monthsSeen: months.size,
      windowMonths: SUGGESTION_WINDOW_MONTHS,
    });
  }
  return suggestions.sort((a, b) => b.monthsSeen - a.monthsSeen || b.amountMinor - a.amountMinor || (a.key < b.key ? -1 : 1));
}
