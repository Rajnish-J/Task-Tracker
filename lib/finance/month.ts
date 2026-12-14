// Month keys and URL state for the finance module (spec 2 FT-NAV-08).
//
// The selected month lives in `?month=YYYY-MM`. The current month is the
// default and is left out of URLs. "Today" is an ISO date (YYYY-MM-DD) in the
// user's timezone, resolved on the server from the shared timezone cookie.

export type MonthKey = `${number}-${string}`;

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

export const FINANCE_MONTH_PARAM = "month";

// Years a month key may fall in. Wide enough for any import, narrow enough to
// reject nonsense like 0001-01.
export const FINANCE_MIN_YEAR = 1970;

export function isMonthKey(raw: unknown): raw is MonthKey {
  if (typeof raw !== "string") return false;
  const match = MONTH_KEY.exec(raw);
  return match !== null && Number(match[1]) >= FINANCE_MIN_YEAR;
}

// "2026-11-14" → "2026-11".
export function currentMonth(today: string): MonthKey {
  return today.slice(0, 7) as MonthKey;
}

export function monthYear(month: MonthKey): { year: number; month: number } {
  const [year, monthNumber] = month.split("-").map(Number);
  return { year, month: monthNumber };
}

export function toMonthKey(year: number, monthNumber: number): MonthKey {
  return `${year}-${String(monthNumber).padStart(2, "0")}` as MonthKey;
}

export function addMonths(month: MonthKey, n: number): MonthKey {
  const { year, month: monthNumber } = monthYear(month);
  const index = year * 12 + (monthNumber - 1) + n;
  return toMonthKey(Math.floor(index / 12), (((index % 12) + 12) % 12) + 1);
}

// Month keys sort lexicographically.
export function compareMonths(a: MonthKey, b: MonthKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Inclusive calendar dates of a month: { from: "2026-02-01", to: "2026-02-28" }.
export function monthBounds(month: MonthKey): { from: string; to: string } {
  const { year, month: monthNumber } = monthYear(month);
  const lastDay = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, "0")}` };
}

// "Nov 2026". Fixed English names, so server and client render the same.
export function formatMonth(month: MonthKey): string {
  const { year, month: monthNumber } = monthYear(month);
  return `${MONTH_NAMES[monthNumber - 1]} ${year}`;
}

// "2026-11-28" → "28 Nov".
export function formatDayMonth(isoDate: string): string {
  return `${Number(isoDate.slice(8, 10))} ${MONTH_NAMES[Number(isoDate.slice(5, 7)) - 1]}`;
}

export function monthName(monthNumber: number): string {
  return MONTH_NAMES[monthNumber - 1];
}

// A month a page may show: a well-formed key, not in the future.
export function isSelectableMonth(raw: unknown, today: string): raw is MonthKey {
  return isMonthKey(raw) && compareMonths(raw, currentMonth(today)) <= 0;
}

// The month for `?month=`. Missing → the current month (canonical). Invalid
// or in the future → the current month, and `canonical: false` so the page
// replaces the URL with the clean one.
export function parseFinanceMonth(
  raw: string | readonly string[] | null | undefined,
  today: string,
): { month: MonthKey; canonical: boolean } {
  const values = raw == null ? [] : typeof raw === "string" ? [raw] : raw;
  const thisMonth = currentMonth(today);
  if (values.length === 0) return { month: thisMonth, canonical: true };
  if (values.length === 1 && isSelectableMonth(values[0], today)) return { month: values[0], canonical: true };
  return { month: thisMonth, canonical: false };
}

// `pathname` with the current query and a patch applied. Every other param
// (`?add=`, filters) is kept. `month` is dropped when it is the current
// month, repeated, malformed or in the future, so URLs stay canonical.
export function buildFinanceHref(
  pathname: string,
  current: { toString(): string } | null | undefined,
  patch: Record<string, string | null>,
  today: string,
): string {
  const params = new URLSearchParams(current?.toString() ?? "");
  for (const [key, value] of Object.entries(patch)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  const months = params.getAll(FINANCE_MONTH_PARAM);
  if (
    months.length > 0 &&
    (months.length > 1 || !isSelectableMonth(months[0], today) || months[0] === currentMonth(today))
  ) {
    params.delete(FINANCE_MONTH_PARAM);
  }
  const query = params.toString();
  return query ? `${pathname}?${query}` : pathname;
}
