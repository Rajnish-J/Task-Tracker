import AsyncStorage from "@react-native-async-storage/async-storage";
import { Poppins_400Regular, Poppins_500Medium, Poppins_700Bold } from "@expo-google-fonts/poppins";
import { Ubuntu_400Regular, Ubuntu_500Medium, Ubuntu_700Bold } from "@expo-google-fonts/ubuntu";
import { useFonts } from "expo-font";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";

import { dark, FONT_FAMILIES, light, type AppFont, type Colors } from "./tokens";

export type ThemePreference = "light" | "dark" | "system";

type Theme = {
  colors: Colors;
  isDark: boolean;
  font: (typeof FONT_FAMILIES)[AppFont];
  preference: ThemePreference;
  fontName: AppFont;
  setPreference: (p: ThemePreference) => void;
  setFontName: (f: AppFont) => void;
};

const KEY = "tasktracker.appearance";
const Ctx = createContext<Theme | null>(null);

export function resolveTheme(preference: ThemePreference, system: "light" | "dark" | null | undefined) {
  const isDark = preference === "system" ? system === "dark" : preference === "dark";
  return { isDark, colors: isDark ? dark : light };
}

// Reads the saved theme/font (kept in step with the web's preferences once signed in).
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPref] = useState<ThemePreference>("system");
  const [fontName, setFont] = useState<AppFont>("ubuntu");
  const [loaded] = useFonts({
    Ubuntu_400Regular, Ubuntu_500Medium, Ubuntu_700Bold, Poppins_400Regular, Poppins_500Medium, Poppins_700Bold,
  });

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (!raw) return;
      try {
        const s = JSON.parse(raw) as { preference?: ThemePreference; font?: AppFont };
        if (s.preference) setPref(s.preference);
        if (s.font && s.font in FONT_FAMILIES) setFont(s.font);
      } catch {
        /* ignore a corrupt value */
      }
    });
  }, []);

  const save = useCallback((preference: ThemePreference, font: AppFont) => {
    AsyncStorage.setItem(KEY, JSON.stringify({ preference, font }));
  }, []);

  const value = useMemo<Theme>(
    () => ({
      ...resolveTheme(preference, system),
      font: FONT_FAMILIES[fontName],
      preference,
      fontName,
      setPreference: (p) => { setPref(p); save(p, fontName); },
      setFontName: (f) => { setFont(f); save(preference, f); },
    }),
    [preference, fontName, system, save],
  );

  if (!loaded) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTheme(): Theme {
  const t = useContext(Ctx);
  if (!t) throw new Error("useTheme must be used inside ThemeProvider");
  return t;
}
