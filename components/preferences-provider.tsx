"use client";

import * as React from "react";
import { toast } from "sonner";

import { updatePreferences } from "@/app/preferences-actions";
import { useFont, type AppFont } from "@/components/font-provider";
import { useTheme } from "@/components/theme-provider";
import { onLocalPreferenceChange } from "@/lib/preference-bridge";
import {
  applyPatch,
  DEFAULT_PREFERENCES,
  mergePatches,
  type Preferences,
  type PreferencesPatch,
} from "@/lib/preferences";
import { readLegacyPreferences } from "@/lib/preferences-legacy";

// The user's saved preferences on the client (HT-FIX-05). The server hands over
// what the account has saved; a change applies at once, then saves in the
// background (batched for a moment) and rolls back with a toast if it fails.
// Theme and font also stay in localStorage, so their inline scripts can apply
// them before paint; the saved value wins whenever it differs.

const SAVE_DELAY_MS = 400;

type PreferencesContextValue = {
  preferences: Preferences;
  setPreferences: (patch: PreferencesPatch) => void;
  // Saves now, for a choice the server must know before the next request.
  // False when it could not be saved.
  savePreferences: (patch: PreferencesPatch) => Promise<boolean>;
};

const PreferencesContext = React.createContext<PreferencesContextValue | null>(null);

export function PreferencesProvider({
  initial,
  empty,
  children,
}: {
  initial: Preferences;
  // True when the account has nothing saved yet: older browser-only choices
  // are uploaded once.
  empty: boolean;
  children: React.ReactNode;
}) {
  const { theme, setTheme } = useTheme();
  const { font, setFont } = useFont();
  const [preferences, setPreferencesState] = React.useState<Preferences>(initial);
  // What the server last confirmed, to roll back to.
  const confirmed = React.useRef<Preferences>(initial);
  const pending = React.useRef<PreferencesPatch>({});
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = React.useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const patch = pending.current;
    pending.current = {};
    if (Object.keys(patch).length === 0) return true;
    try {
      const result = await updatePreferences(patch);
      if (!result.ok) throw new Error(result.message);
      confirmed.current = applyPatch(confirmed.current, patch);
      return true;
    } catch {
      // Back to what the account has, including the cached theme and font.
      const back = applyPatch(confirmed.current, pending.current);
      setPreferencesState(back);
      setTheme(back.theme, { sync: false });
      setFont(back.font as AppFont, { sync: false });
      toast.error("Couldn't save your settings. Check your connection and try again.");
      return false;
    }
  }, [setFont, setTheme]);

  const setPreferences = React.useCallback(
    (patch: PreferencesPatch) => {
      setPreferencesState((now) => applyPatch(now, patch));
      pending.current = mergePatches(pending.current, patch);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  const savePreferences = React.useCallback(
    (patch: PreferencesPatch) => {
      setPreferencesState((now) => applyPatch(now, patch));
      pending.current = mergePatches(pending.current, patch);
      return flush();
    },
    [flush],
  );

  // Theme and font changes come from the settings page and the quick toggles,
  // which talk to their own providers; mirror them here.
  React.useEffect(() => onLocalPreferenceChange(setPreferences), [setPreferences]);

  // Once per mount: make this device show what the account has saved, or, for
  // an account with nothing saved, upload what this browser kept.
  React.useEffect(() => {
    if (empty) {
      const legacy = readLegacyPreferences((key) => window.localStorage.getItem(key));
      if (Object.keys(legacy).length > 0) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setPreferences(legacy);
      }
      return;
    }
    if (theme !== initial.theme) setTheme(initial.theme, { sync: false });
    if (font !== initial.font) setFont(initial.font as AppFont, { sync: false });
    // Runs once on purpose: later theme or font changes are the user's own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Send anything still waiting when the tab is hidden or closed.
  React.useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onHide);
    };
  }, [flush]);

  const value = React.useMemo(
    () => ({ preferences, setPreferences, savePreferences }),
    [preferences, setPreferences, savePreferences],
  );
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

// Outside a provider (a page that doesn't mount one) the defaults apply and
// changes are ignored, so a stray caller can't crash a page.
const FALLBACK: PreferencesContextValue = {
  preferences: DEFAULT_PREFERENCES,
  setPreferences: () => {},
  savePreferences: async () => false,
};

export function usePreferences(): PreferencesContextValue {
  return React.useContext(PreferencesContext) ?? FALLBACK;
}
