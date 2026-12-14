// Money helpers for the finance module (spec 3 FT-LEDGER-01).
//
// Every amount is an integer number of paise ("minor" units: ₹1 = 100). No
// function here does arithmetic on fractional rupees: parsing splits the
// string into rupees and paise, formatting splits the integer with % and
// division by 100, and sums assert Number.isSafeInteger.

const RUPEE = "₹";
// U+2212, the typographic minus. parseMoneyInput accepts it and "-".
const MINUS = "−";

export type FormatMoneyOptions = {
  // Prefix positive amounts with "+" (deltas such as a reconcile difference).
  sign?: boolean;
  // Short form for tight spaces: ₹950, ₹12.5K, ₹1.2L, ₹3.4Cr.
  compact?: boolean;
};

function assertSafe(value: number, what: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${what} is not a safe integer number of paise: ${value}`);
  }
  return value;
}

// "1234567" → "12,34,567" (Indian grouping: last three digits, then pairs).
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const last3 = digits.slice(-3);
  const rest = digits.slice(0, -3);
  const pairs = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${pairs},${last3}`;
}

// One decimal, dropped when it is .0: 12 → "12", 12.5 → "12.5".
function oneDecimal(tenths: number): string {
  const whole = Math.trunc(tenths / 10);
  const fraction = tenths % 10;
  return fraction === 0 ? String(whole) : `${whole}.${fraction}`;
}

function compactRupees(absMinor: number): string {
  const rupees = Math.trunc(absMinor / 100);
  const units: [number, string][] = [
    [1_00_00_000, "Cr"],
    [1_00_000, "L"],
    [1_000, "K"],
  ];
  for (const [size, suffix] of units) {
    if (rupees >= size) {
      // Tenths of the unit, rounded half up, on integers.
      const tenths = Math.round((rupees * 10) / size);
      return `${oneDecimal(tenths)}${suffix}`;
    }
  }
  return String(rupees);
}

// ₹1,00,000 · ₹17.50 · −₹12,500 · +₹480 (sign) · ₹1.2L (compact).
// Paise are shown only when they are not .00.
export function formatMoney(minor: number, options: FormatMoneyOptions = {}): string {
  assertSafe(minor, "formatMoney");
  const negative = minor < 0;
  const abs = Math.abs(minor);
  let body: string;
  if (options.compact) {
    body = compactRupees(abs);
  } else {
    const rupees = Math.trunc(abs / 100);
    const paise = abs % 100;
    body = groupIndian(String(rupees)) + (paise === 0 ? "" : `.${String(paise).padStart(2, "0")}`);
  }
  const prefix = negative ? MINUS : options.sign && minor > 0 ? "+" : "";
  return `${prefix}${RUPEE}${body}`;
}

export type ParseMoneyOptions = {
  // Reconcile and opening balances may be negative; transaction amounts not.
  allowNegative?: boolean;
};

const AMOUNT = /^(\d*)(?:\.(\d{0,2}))?$/;

// What a person types → integer paise, or null when it isn't an amount.
// Accepts "1,00,000", "₹ 250.5", "Rs. 99", "INR 10", "17.50", ".5".
// Grouping commas are stripped, not validated. More than two decimals is null.
export function parseMoneyInput(input: string, options: ParseMoneyOptions = {}): number | null {
  let text = input.trim();
  let negative = false;
  if (text.startsWith("-") || text.startsWith(MINUS)) {
    negative = true;
    text = text.slice(1).trim();
  }
  text = text
    .replace(/^(₹|rs\.?|inr)/i, "")
    .replace(/[\s,]/g, "");
  // A sign written after the currency: "₹-250".
  if (!negative && (text.startsWith("-") || text.startsWith(MINUS))) {
    negative = true;
    text = text.slice(1);
  }
  const match = AMOUNT.exec(text);
  if (!match) return null;
  const [, rupeesPart, paisePart = ""] = match;
  if (rupeesPart === "" && paisePart === "") return null;
  const rupees = rupeesPart === "" ? 0 : Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, "0"));
  const minor = rupees * 100 + paise;
  if (!Number.isSafeInteger(minor)) return null;
  if (negative && minor !== 0) {
    if (!options.allowNegative) return null;
    return -minor;
  }
  return minor;
}

// Σ of paise values, asserting the running sum stays a safe integer.
export function sumMinor(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) {
    total = assertSafe(total + assertSafe(value, "sumMinor value"), "sumMinor total");
  }
  return total;
}

// The one place a database sum becomes a number. Postgres returns SUM(bigint)
// as numeric, which the driver hands over as a string; null (no rows) is 0.
export function toMinor(value: string | number | bigint | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const minor = typeof value === "number" ? value : Number(value);
  return assertSafe(minor, "toMinor");
}
