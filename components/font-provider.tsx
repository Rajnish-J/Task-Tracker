"use client";

import * as React from "react";
import { useServerInsertedHTML } from "next/navigation";

import { DEFAULT_FONT, FONT_OPTIONS, type AppFont } from "@/lib/fonts";
import { notifyPreferenceChange } from "@/lib/preference-bridge";

// Per-device app font preference. Mirrors ThemeProvider: an inline script in
// <head> (server-inserted, never in the client React tree) applies the stored
// choice to <html data-font> before paint, so there is no font flash on reload.
// globals.css maps each data-font value to --font-sans; no attribute = default.

export { DEFAULT_FONT, FONT_OPTIONS, type AppFont };

const STORAGE_KEY = "app-font";

const FONT_VALUES: readonly string[] = FONT_OPTIONS.map((option) => option.value);

function isAppFont(value: unknown): value is AppFont {
  return typeof value === "string" && FONT_VALUES.includes(value);
}

function applyFont(font: AppFont) {
  const root = document.documentElement;
  if (font === DEFAULT_FONT) {
    delete root.dataset.font;
  } else {
    root.dataset.font = font;
  }
}

const fontScript = `(function(){try{var f=localStorage.getItem('${STORAGE_KEY}');var ok=${JSON.stringify(
  FONT_VALUES,
)};if(f&&f!=='${DEFAULT_FONT}'&&ok.indexOf(f)!==-1){document.documentElement.dataset.font=f;}}catch(_){}})();`;

type FontContextValue = {
  font: AppFont;
  // `sync: false` applies a font without saving it to the account.
  setFont: (font: AppFont, options?: { sync?: boolean }) => void;
};

const FontContext = React.createContext<FontContextValue | undefined>(undefined);

export function FontProvider({ children }: { children: React.ReactNode }) {
  // useServerInsertedHTML fires once per streaming flush; emit the script once.
  const injected = React.useRef(false);
  useServerInsertedHTML(() => {
    if (injected.current) return null;
    injected.current = true;
    return <script dangerouslySetInnerHTML={{ __html: fontScript }} />;
  });

  // Same initial value on server and client so hydration matches; the inline
  // script has already applied the stored font to <html> before paint.
  const [font, setFontState] = React.useState<AppFont>(DEFAULT_FONT);

  React.useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(STORAGE_KEY);
    } catch {
      // Ignore storage failures (private mode, etc.).
    }
    if (isAppFont(stored)) {
      // Deliberate external-store sync: localStorage can only be read after
      // mount to avoid an SSR/client mismatch, so this is not derived state.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFontState(stored);
    }
  }, []);

  const setFont = React.useCallback((next: AppFont, options?: { sync?: boolean }) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Ignore storage failures (private mode, etc.).
    }
    applyFont(next);
    setFontState(next);
    if (options?.sync !== false) notifyPreferenceChange({ font: next });
  }, []);

  const value = React.useMemo(() => ({ font, setFont }), [font, setFont]);

  return <FontContext.Provider value={value}>{children}</FontContext.Provider>;
}

export function useFont() {
  const context = React.useContext(FontContext);
  if (!context) {
    throw new Error("useFont must be used within a FontProvider");
  }
  return context;
}
