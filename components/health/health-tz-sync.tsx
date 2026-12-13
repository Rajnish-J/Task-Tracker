"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { HEALTH_TZ_COOKIE } from "@/lib/health/dates";

// Stores the browser's timezone in a cookie so the server resolves "today"
// (log-date defaults, ranges, "not in the future" checks) on the user's
// calendar rather than the server's. Refreshes once when it changes so the
// first render after sign-in or travel picks up the right day.
export function HealthTzSync() {
  const router = useRouter();

  React.useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone) return;
    const current = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${HEALTH_TZ_COOKIE}=`))
      ?.slice(HEALTH_TZ_COOKIE.length + 1);
    if (current && decodeURIComponent(current) === timeZone) return;
    document.cookie = `${HEALTH_TZ_COOKIE}=${encodeURIComponent(timeZone)}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router]);

  return null;
}
