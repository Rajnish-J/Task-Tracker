"use client";

import * as React from "react";

import { usePreferences } from "@/components/preferences-provider";
import { knownModelId } from "@/lib/ai/model-catalog";
import {
  CONSENT_TRACKERS,
  EVERY_TOOL_NAME,
  withFormerNames,
  type ConsentTracker,
  type Tracker,
} from "@/lib/ai/tool-catalog";

// What an empty chat shows on a tracker's page: the permission notice first, and
// the quick starts of Tasks if the user said "Not now".
export function useTrackerStart(page: Tracker) {
  const { trackers } = useTrackerConsent();
  const [declined, setDeclined] = React.useState<ConsentTracker[]>([]);
  const unasked = CONSENT_TRACKERS.find((tracker) => tracker === page && !trackers.includes(tracker));
  const asking = unasked && !declined.includes(unasked) ? unasked : undefined;
  return {
    asking,
    decline: () => asking && setDeclined((current) => [...current, asking]),
    starts: unasked ? ("tasks" as const) : page,
  };
}

// Chat settings: which model to use, which tools are switched off, and whether
// the assistant narrows the tool list per message. Saved to the user's account
// (HT-FIX-05) and shared by the /chat page and the floating widget, so a change
// in one applies to both, on every device.
// The trackers whose data the user lets the assistant send to the AI
// (CHAT-TRACK-03). The server checks the saved choice, so allowing one waits
// until it is saved.
export function useTrackerConsent() {
  const { preferences, savePreferences } = usePreferences();
  const { trackers } = preferences.chat;
  const setAllowed = React.useCallback(
    (tracker: ConsentTracker, allowed: boolean) =>
      savePreferences({
        chat: { trackers: [...trackers.filter((name) => name !== tracker), ...(allowed ? [tracker] : [])] },
      }),
    [savePreferences, trackers],
  );
  return { trackers, setAllowed };
}

export function useChatPreferences() {
  const { preferences, setPreferences } = usePreferences();
  const model = knownModelId(preferences.chat.model);
  const disabledList = preferences.chat.disabledTools;
  const disabledTools = React.useMemo(() => new Set(disabledList), [disabledList]);

  const setModel = React.useCallback((next: string) => setPreferences({ chat: { model: next } }), [setPreferences]);
  const setDisabledTools = React.useCallback(
    (next: Set<string>) => setPreferences({ chat: { disabledTools: [...next] } }),
    [setPreferences],
  );

  const toggleTools = React.useCallback(
    (names: string[], enabled: boolean) => {
      const next = new Set(disabledList);
      // Former names too, or a saved "off" would switch the tool off again.
      for (const name of names.flatMap(withFormerNames)) {
        if (enabled) next.delete(name);
        else next.add(name);
      }
      setPreferences({ chat: { disabledTools: [...next] } });
    },
    [disabledList, setPreferences],
  );

  const toggleTool = React.useCallback(
    (name: string, enabled: boolean) => toggleTools([name], enabled),
    [toggleTools],
  );

  // Omitted entirely when everything is enabled: the server treats an absent
  // list as "no filter", which keeps the request (and its prompt cache) on the
  // default tool set.
  const enabledTools = React.useMemo(
    () => (disabledTools.size === 0 ? undefined : EVERY_TOOL_NAME.filter((name) => !disabledTools.has(name))),
    [disabledTools],
  );

  return {
    model,
    setModel,
    disabledTools,
    enabledTools,
    toggleTool,
    toggleTools,
    setDisabledTools,
  };
}
