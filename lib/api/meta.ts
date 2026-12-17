import type { MetaResponse } from "./contracts";

// Bump only for a breaking change (which would live under /api/v2).
export const API_VERSION = 1;

// The oldest app build the server still supports; raise MIN_APP_VERSION to
// send older sideloaded APKs to the Update screen.
export function getMeta(): MetaResponse {
  return {
    apiVersion: API_VERSION,
    minAppVersion: process.env.MIN_APP_VERSION?.trim() || "0.0.0",
    apkUrl: process.env.LATEST_APK_URL?.trim() || null,
  };
}
