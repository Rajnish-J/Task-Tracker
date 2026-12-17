// GET /api/v1/sessions: the devices signed in to the account. The session
// token itself never leaves the server; clients revoke by `id`.
export type SessionInfo = {
  id: string;
  // "Chrome on Windows", "Android app", ...
  device: string;
  ipAddress: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  current: boolean;
};

export type SessionsResponse = { sessions: SessionInfo[] };

// POST /api/v1/sessions/revoke-others
export type RevokeOthersResponse = { revoked: number };
