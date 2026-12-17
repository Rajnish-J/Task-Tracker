import { auth } from "@/lib/auth";
import { MutationError } from "@/lib/db/mutations";
import type { SessionInfo } from "@/lib/api/contracts/sessions";

import { deviceLabel } from "./device";

type RawSession = {
  id: string;
  token: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
  expiresAt: Date | string;
};

const iso = (d: Date | string) => new Date(d).toISOString();

// The tokens stay here: callers get ids, and revoke by id.
async function loadSessions(headers: Headers): Promise<{ raw: RawSession[]; currentId: string | null }> {
  const [list, current] = await Promise.all([
    auth.api.listSessions({ headers }) as Promise<RawSession[]>,
    auth.api.getSession({ headers }),
  ]);
  return { raw: list, currentId: current?.session.id ?? null };
}

export async function listSessionsCore(headers: Headers): Promise<SessionInfo[]> {
  const { raw, currentId } = await loadSessions(headers);
  return raw
    .map((s) => ({
      id: s.id,
      device: deviceLabel(s.userAgent),
      ipAddress: s.ipAddress ?? null,
      createdAt: iso(s.createdAt),
      lastActiveAt: iso(s.updatedAt),
      expiresAt: iso(s.expiresAt),
      current: s.id === currentId,
    }))
    .sort((a, b) => Number(b.current) - Number(a.current) || b.lastActiveAt.localeCompare(a.lastActiveAt));
}

// Signs one device out. Only the caller's own sessions are listed, so another
// user's id is simply "not found". The current device signs out the normal way.
export async function revokeSessionCore(headers: Headers, id: string): Promise<void> {
  const { raw, currentId } = await loadSessions(headers);
  const target = raw.find((s) => s.id === id);
  if (!target) throw new MutationError("That session wasn't found.", "not_found");
  if (target.id === currentId) throw new MutationError("Use Sign out to end this device's session.", "invalid");
  await auth.api.revokeSession({ headers, body: { token: target.token } });
}

export async function revokeOtherSessionsCore(headers: Headers): Promise<number> {
  const { raw, currentId } = await loadSessions(headers);
  const others = raw.filter((s) => s.id !== currentId).length;
  await auth.api.revokeOtherSessions({ headers });
  return others;
}
