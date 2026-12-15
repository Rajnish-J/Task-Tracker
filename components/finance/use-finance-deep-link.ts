"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { useFinanceShell } from "@/components/finance/finance-shell-context";
import { buildFinanceHref } from "@/lib/finance/month";
import {
  ADD_PARAM_KEYS,
  parseAddLink,
  type AddLink,
  type TransactionFormData,
} from "@/lib/finance/transaction-form";

// `?add=expense|income|transfer` with optional `account`, `category` and
// `date` prefills (spec 5 FT-TXN-03), for the budget and account cards, home
// screen shortcuts and bookmarks. Modelled on components/health/use-health-deep-link.ts.
//
// - The dialog opens once, after mount (never during the server render).
// - The consumed value is remembered, so a re-render or a refresh of the
//   route data doesn't reopen it.
// - An unknown `add` value never opens anything and is stripped at once.
// - clear() removes only the add params with router.replace (no history
//   entry; the month, filters and scroll position kept), so Back and a reload
//   after closing don't reopen it.
export function useFinanceAddParam(
  data: Pick<TransactionFormData, "accounts" | "categories">,
  onOpen: (link: AddLink) => void,
): () => void {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { today } = useFinanceShell();
  const addParam = searchParams.get("add");
  const consumed = React.useRef<string | null>(null);
  const openRef = React.useRef(onOpen);
  const dataRef = React.useRef(data);

  React.useEffect(() => {
    openRef.current = onOpen;
    dataRef.current = data;
  });

  const clear = React.useCallback(() => {
    if (!ADD_PARAM_KEYS.some((key) => searchParams.get(key) !== null)) return;
    const patch = Object.fromEntries(ADD_PARAM_KEYS.map((key) => [key, null]));
    router.replace(buildFinanceHref(pathname, searchParams, patch, today), { scroll: false });
  }, [pathname, router, searchParams, today]);

  React.useEffect(() => {
    if (addParam === null) {
      consumed.current = null;
      return;
    }
    if (consumed.current === addParam) return;
    consumed.current = addParam;
    const link = parseAddLink(searchParams, dataRef.current, today);
    if (link) openRef.current(link);
    else clear();
  }, [addParam, clear, searchParams, today]);

  return clear;
}

// True when typing would go into a field, so a bare-letter shortcut mustn't fire.
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    target.getAttribute("role") === "combobox" ||
    target.getAttribute("role") === "textbox"
  );
}
