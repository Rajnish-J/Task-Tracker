import type { ZodType } from "zod";

import { formatMoney, parseMoneyInput } from "@/lib/finance/money";

/** Runs a shared Zod schema and returns the first message per field (empty when valid). */
export function fieldErrors<T>(schema: ZodType<T>, input: unknown): { data?: T; errors: Record<string, string> } {
  const r = schema.safeParse(input);
  if (r.success) return { data: r.data, errors: {} };
  const errors: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const key = issue.path.join(".") || "_";
    errors[key] ??= issue.message;
  }
  return { errors };
}

/** Keeps only what can form an amount while typing: digits and one '.' with at most 2 decimals. */
export function sanitizeAmount(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length ? `${whole}.${rest.join("").slice(0, 2)}` : whole;
}

/** "1234567.5" → "12,34,567.5" (Indian grouping while typing, no ₹, no padding). */
export function groupAmountText(text: string): string {
  const [whole = "", frac] = sanitizeAmount(text).split(".");
  const grouped = whole.length <= 3 ? whole : `${whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${whole.slice(-3)}`;
  return frac === undefined ? grouped : `${grouped}.${frac}`;
}

/** Paise ⇄ text for the amount field. */
export const paiseToText = (minor: number | null) => (minor === null ? "" : groupAmountText(formatMoney(minor).replace(/^[^\d]*/, "").replace(/,/g, "")));
export const textToPaise = (text: string) => parseMoneyInput(text);

/** Whole-number or decimal parsing for number fields; null when empty/invalid. */
export function parseNumber(text: string): number | null {
  const t = text.trim();
  if (!t || !/^-?\d*\.?\d*$/.test(t) || t === "-" || t === ".") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
