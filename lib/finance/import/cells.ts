// Cell readers shared by both adapters: text, money and dates.

import { FINANCE_LIMITS } from "@/lib/finance/constants";
import type { Cell } from "@/lib/finance/import/xlsx";

// Lowercase, letters and digits only: "Sub Category", "sub_category" and
// "SUB-CATEGORY" are the same header.
export function normalizeHeader(raw: Cell): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/^﻿/, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "");
}

// Header text to its column index, the first column winning a duplicate name.
export function headerIndex(row: readonly Cell[]): Map<string, number> {
  const index = new Map<string, number>();
  row.forEach((cell, i) => {
    const key = normalizeHeader(cell);
    if (key !== "" && !index.has(key)) index.set(key, i);
  });
  return index;
}

export function cellText(cell: Cell | undefined): string {
  if (cell === null || cell === undefined) return "";
  if (cell instanceof Date) return cell.toISOString();
  return String(cell).replace(/\s+/g, " ").trim();
}

export type AmountResult = { minor: number } | { error: string };

// Rupees to paise, rounding half away from zero. 17.5 → 1750. Accepts a
// number or text like "1,250.50" or "₹50.0". The amount must be positive.
export function parseAmountMinor(cell: Cell | undefined): AmountResult {
  let value: number;
  if (typeof cell === "number") {
    value = cell;
  } else if (typeof cell === "string") {
    const cleaned = cell.replace(/[₹,\s]/g, "");
    if (cleaned === "" || !/^-?\d*\.?\d+$/.test(cleaned)) return { error: `"${cell}" isn't an amount` };
    value = Number(cleaned);
  } else {
    return { error: "The amount is missing" };
  }
  if (!Number.isFinite(value)) return { error: "The amount isn't a number" };
  if (value <= 0) return { error: "The amount must be more than zero" };
  const minor = Math.round(value * 100);
  if (minor < FINANCE_LIMITS.minAmountMinor) return { error: "The amount is less than one paisa" };
  if (minor > FINANCE_LIMITS.maxAmountMinor) return { error: "The amount is over ₹1 crore" };
  return { minor };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

const pad = (n: number): string => String(n).padStart(2, "0");

function validDate(year: number, month: number, day: number): string | null {
  if (month < 1 || month > 12 || day < 1 || year < 1970 || year > 2200) return null;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > last) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

export type DateResult = { date: string; time: string | null } | { error: string };

// A real date cell, or text "DD-MMM-YYYY" (also "DD/MM/YYYY" and ISO text).
// A Date's UTC fields are the wall-clock value; no zone shift is applied.
export function parseDateCell(cell: Cell | undefined): DateResult {
  if (cell instanceof Date) {
    if (Number.isNaN(cell.getTime())) return { error: "The date isn't valid" };
    const date = validDate(cell.getUTCFullYear(), cell.getUTCMonth() + 1, cell.getUTCDate());
    if (!date) return { error: "The date isn't valid" };
    const hasTime = cell.getUTCHours() + cell.getUTCMinutes() + cell.getUTCSeconds() > 0;
    const time = hasTime ? `${pad(cell.getUTCHours())}:${pad(cell.getUTCMinutes())}:${pad(cell.getUTCSeconds())}` : null;
    return { date, time };
  }
  if (typeof cell !== "string" || cell.trim() === "") return { error: "The date is missing" };
  const text = cell.trim();

  const named = /^(\d{1,2})[-\s/]([A-Za-z]{3})[A-Za-z]*[-\s/,]+(\d{4})$/.exec(text);
  if (named) {
    const month = MONTHS.indexOf(named[2].toLowerCase()) + 1;
    const date = month > 0 ? validDate(Number(named[3]), month, Number(named[1])) : null;
    if (date) return { date, time: null };
  }
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
  if (iso) {
    const date = validDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    if (date) return { date, time: iso[4] ? `${iso[4]}:${iso[5]}:${iso[6] ?? "00"}` : null };
  }
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  if (dmy) {
    const date = validDate(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));
    if (date) return { date, time: null };
  }
  return { error: `"${text}" isn't a date` };
}
