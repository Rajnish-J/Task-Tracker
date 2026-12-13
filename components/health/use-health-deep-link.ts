"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { buildHealthHref } from "@/lib/health/range";

// Reads one query param that opens a dialog (`?add=food`, `?entry=<id>`) and
// returns a function that removes it again, keeping every other param (the
// range in particular) and the scroll position. Spec 9's deep-link hook
// generalises this.
export function useHealthDeepLink(key: string): [value: string | null, clear: () => void] {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const value = searchParams.get(key);

  const clear = React.useCallback(() => {
    if (searchParams.get(key) === null) return;
    router.replace(buildHealthHref(pathname, searchParams, { [key]: null }), { scroll: false });
  }, [key, pathname, router, searchParams]);

  return [value, clear];
}
