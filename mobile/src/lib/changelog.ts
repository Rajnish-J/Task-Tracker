import releases from "@/content/changelog.json";

export type ReleaseEntry = {
  version: string;
  date: string;
  badge: "New" | "Fixed" | "Changed";
  title: string;
  details?: string[];
};

// The web's release notes, newest first (content/changelog.json).
export const CHANGELOG = releases as ReleaseEntry[];
