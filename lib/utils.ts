import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const SAFE_URL_PROTOCOLS = new Set(["http:", "https:"]);

// Only http(s) is ever safe to render as a real <a href> — used both to
// reject bad input on save and to defend rendering against any row that
// predates this check.
export function isSafeHttpUrl(value: string): boolean {
  try {
    return SAFE_URL_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}
