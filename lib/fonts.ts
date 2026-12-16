// The app fonts a user can pick (Settings → Appearance). A plain module, not
// the client FontProvider, so server code (lib/preferences.ts) can read it.
export const FONT_OPTIONS = [
  { value: "ubuntu", label: "Ubuntu", cssVar: "--font-ubuntu" },
  { value: "poppins", label: "Poppins", cssVar: "--font-poppins" },
] as const;

export type AppFont = (typeof FONT_OPTIONS)[number]["value"];

export const DEFAULT_FONT: AppFont = "ubuntu";
