export type { ApiFailure, ApiFieldErrors, ApiResponse, ApiSuccess } from "./envelope";

// GET /api/v1/meta
export type MetaResponse = {
  apiVersion: number;
  // Apps older than this show the Update screen.
  minAppVersion: string;
  // Where the Update screen sends people for the latest APK (null when unset).
  apkUrl: string | null;
};

// GET /api/v1/me
export type MeResponse = {
  id: string;
  email: string;
  name: string;
  image: string | null;
};
export type { RevokeOthersResponse, SessionInfo, SessionsResponse } from "./sessions";
