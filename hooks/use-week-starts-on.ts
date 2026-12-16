"use client";

import * as React from "react";

import { usePreferences } from "@/components/preferences-provider";

// Which day the Timeline's week view starts on. Saved to the user's account
// (HT-FIX-05), so it follows them to every device. The default is the day the
// Timeline was hardcoded to before this setting existed (Monday).
export function useWeekStartsOn() {
  const { preferences, setPreferences } = usePreferences();
  const setWeekStartsOn = React.useCallback(
    (value: 0 | 1) => setPreferences({ weekStartsOn: value }),
    [setPreferences],
  );
  return { weekStartsOn: preferences.weekStartsOn, setWeekStartsOn };
}
