"use client";

import * as React from "react";

import { useHealthDeepLink } from "@/components/health/use-health-deep-link";
import { parseAddParam, type HealthAddTarget } from "@/lib/health/metrics";

// `?add=food|water|activity|weight` (spec 9 HT-ADD-06), for bookmarks, home
// screen shortcuts and future reminders. The older `?add=steps` and
// `?add=workout` still resolve; anything else is ignored silently.
//
// - The dialog opens once, after mount (never during the server render).
// - The consumed value is remembered, so a re-render or a refresh of the
//   route data doesn't reopen it.
// - clear() removes only `add` with router.replace (no history entry, the
//   range and scroll position kept), so Back and a reload after closing
//   don't reopen it either.
// - The URL only records the entry point; the chooser's steps live in React.
export function useHealthAddParam(onOpen: (target: HealthAddTarget) => void): () => void {
  const [addParam, clearAddParam] = useHealthDeepLink("add");
  const consumed = React.useRef<string | null>(null);
  const openRef = React.useRef(onOpen);

  React.useEffect(() => {
    openRef.current = onOpen;
  });

  React.useEffect(() => {
    if (addParam === null) {
      consumed.current = null;
      return;
    }
    if (consumed.current === addParam) return;
    consumed.current = addParam;
    const target = parseAddParam(addParam);
    if (target) openRef.current(target);
  }, [addParam]);

  return clearAddParam;
}
