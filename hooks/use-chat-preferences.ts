"use client";

import * as React from "react";

import { DEFAULT_MODEL_ID, isKnownModelId } from "@/lib/ai/model-catalog";
import { ALL_TOOL_NAMES } from "@/lib/ai/tool-catalog";

// Per-browser chat settings: which model to use, which tools are switched off,
// and whether the assistant narrows the tool list per message. Shared by the
// /chat page and the floating widget, so changing a setting in one applies to
// both. Mirrors the SSR-safe pattern in use-task-defaults.ts: start from a fixed
// fallback so server and first client render match, then sync in an effect.
const MODEL_KEY = "chat.model";
const DISABLED_TOOLS_KEY = "chat.disabledTools";
const AUTO_SELECT_KEY = "chat.autoSelect";

function readDisabledTools(): Set<string> {
  try {
    const raw = localStorage.getItem(DISABLED_TOOLS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    // Drop names from a retired catalog, or the count would read wrong forever.
    return new Set(parsed.filter((name): name is string => ALL_TOOL_NAMES.includes(name as string)));
  } catch {
    return new Set();
  }
}

export function useChatPreferences() {
  const [model, setModelState] = React.useState(DEFAULT_MODEL_ID);
  const [disabledTools, setDisabledToolsState] = React.useState<Set<string>>(() => new Set());
  const [autoSelect, setAutoSelectState] = React.useState(true);

  React.useEffect(() => {
    // Deliberate external-store sync: localStorage can only be read after mount
    // to avoid an SSR/client mismatch, so this is not derived state.
    const storedModel = localStorage.getItem(MODEL_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (storedModel && isKnownModelId(storedModel)) setModelState(storedModel);
    const stored = readDisabledTools();
    if (stored.size > 0) setDisabledToolsState(stored);
    const storedAuto = localStorage.getItem(AUTO_SELECT_KEY);
    if (storedAuto !== null) setAutoSelectState(storedAuto === "true");
  }, []);

  const setModel = React.useCallback((next: string) => {
    localStorage.setItem(MODEL_KEY, next);
    setModelState(next);
  }, []);

  const setAutoSelect = React.useCallback((next: boolean) => {
    localStorage.setItem(AUTO_SELECT_KEY, String(next));
    setAutoSelectState(next);
  }, []);

  const persistDisabled = React.useCallback((next: Set<string>) => {
    localStorage.setItem(DISABLED_TOOLS_KEY, JSON.stringify([...next]));
    setDisabledToolsState(next);
  }, []);

  const toggleTool = React.useCallback(
    (name: string, enabled: boolean) => {
      setDisabledToolsState((current) => {
        const next = new Set(current);
        if (enabled) next.delete(name);
        else next.add(name);
        localStorage.setItem(DISABLED_TOOLS_KEY, JSON.stringify([...next]));
        return next;
      });
    },
    [],
  );

  const toggleTools = React.useCallback((names: string[], enabled: boolean) => {
    setDisabledToolsState((current) => {
      const next = new Set(current);
      for (const name of names) {
        if (enabled) next.delete(name);
        else next.add(name);
      }
      localStorage.setItem(DISABLED_TOOLS_KEY, JSON.stringify([...next]));
      return next;
    });
  }, []);

  // Omitted entirely when everything is enabled: the server treats an absent
  // list as "no filter", which keeps the request (and its prompt cache) on the
  // default tool set.
  const enabledTools = React.useMemo(
    () =>
      disabledTools.size === 0
        ? undefined
        : ALL_TOOL_NAMES.filter((name) => !disabledTools.has(name)),
    [disabledTools],
  );

  return {
    model,
    setModel,
    disabledTools,
    enabledTools,
    toggleTool,
    toggleTools,
    setDisabledTools: persistDisabled,
    autoSelect,
    setAutoSelect,
  };
}
