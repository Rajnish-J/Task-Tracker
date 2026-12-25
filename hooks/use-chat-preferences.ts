"use client";

import * as React from "react";

import { usePreferences } from "@/components/preferences-provider";
import { knownModelId } from "@/lib/ai/model-catalog";
import { ALL_TOOL_NAMES, withFormerNames } from "@/lib/ai/tool-catalog";

// Chat settings: which model to use, which tools are switched off, and whether
// the assistant narrows the tool list per message. Saved to the user's account
// (HT-FIX-05) and shared by the /chat page and the floating widget, so a change
// in one applies to both, on every device.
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
    () => (disabledTools.size === 0 ? undefined : ALL_TOOL_NAMES.filter((name) => !disabledTools.has(name))),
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
