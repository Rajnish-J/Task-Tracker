"use client";

import * as React from "react";

import { usePreferences } from "@/components/preferences-provider";
import { PRIORITY_VALUES } from "@/lib/preferences";

// The priority and tag a new task or story task starts with. Saved to the
// user's account (HT-FIX-05), so they follow the user to every device.
export function useTaskDefaults() {
  const { preferences, setPreferences } = usePreferences();

  const setDefaultPriority = React.useCallback(
    (priority: string) => {
      if (!(PRIORITY_VALUES as readonly string[]).includes(priority)) return;
      setPreferences({ taskDefaults: { priority: priority as (typeof PRIORITY_VALUES)[number] } });
    },
    [setPreferences],
  );

  const setDefaultTagId = React.useCallback(
    (tagId: string | null) => setPreferences({ taskDefaults: { tagId } }),
    [setPreferences],
  );

  return {
    defaultPriority: preferences.taskDefaults.priority,
    defaultTagId: preferences.taskDefaults.tagId,
    setDefaultPriority,
    setDefaultTagId,
  };
}
