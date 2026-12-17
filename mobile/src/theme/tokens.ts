// The web's colour tokens (app/globals.css), converted from oklch to hex for React Native.
export type Colors = {
  background: string; foreground: string; card: string; cardForeground: string;
  popover: string; popoverForeground: string; primary: string; primaryForeground: string;
  secondary: string; secondaryForeground: string; muted: string; mutedForeground: string;
  accent: string; accentForeground: string; destructive: string; border: string; input: string; ring: string;
  chart: [string, string, string, string, string];
};

export const light: Colors = {
  background: "#ffffff", foreground: "#0a0a0a", card: "#ffffff", cardForeground: "#0a0a0a",
  popover: "#ffffff", popoverForeground: "#0a0a0a", primary: "#171717", primaryForeground: "#fafafa",
  secondary: "#f5f5f5", secondaryForeground: "#171717", muted: "#f5f5f5", mutedForeground: "#737373",
  accent: "#f5f5f5", accentForeground: "#171717", destructive: "#e7000b", border: "#e5e5e5", input: "#e5e5e5", ring: "#a1a1a1",
  chart: ["#d4d4d4", "#737373", "#525252", "#404040", "#262626"],
};

export const dark: Colors = {
  background: "#0a0a0a", foreground: "#fafafa", card: "#171717", cardForeground: "#fafafa",
  popover: "#171717", popoverForeground: "#fafafa", primary: "#e5e5e5", primaryForeground: "#171717",
  secondary: "#262626", secondaryForeground: "#fafafa", muted: "#262626", mutedForeground: "#a1a1a1",
  accent: "#262626", accentForeground: "#fafafa", destructive: "#ff6467", border: "rgba(255,255,255,0.1)", input: "rgba(255,255,255,0.15)", ring: "#737373",
  chart: ["#d4d4d4", "#737373", "#525252", "#404040", "#262626"],
};

export const radius = { base: 10, sm: 6, md: 8, lg: 10, xl: 14, "2xl": 18 } as const;

// Module accents, matching the web's gradients (lib/modules.ts): indigo, emerald, amber.
export const MODULE_ACCENTS = {
  tasks: { from: "#6366f1", to: "#0ea5e9" },
  health: { from: "#10b981", to: "#14b8a6" },
  finance: { from: "#f59e0b", to: "#f97316" },
} as const;
export type ModuleKey = keyof typeof MODULE_ACCENTS;

// Web fonts a person can pick in Settings (lib/fonts.ts) and their loaded family names.
export const FONT_FAMILIES = {
  ubuntu: { regular: "Ubuntu_400Regular", medium: "Ubuntu_500Medium", bold: "Ubuntu_700Bold" },
  poppins: { regular: "Poppins_400Regular", medium: "Poppins_500Medium", bold: "Poppins_700Bold" },
} as const;
export type AppFont = keyof typeof FONT_FAMILIES;
