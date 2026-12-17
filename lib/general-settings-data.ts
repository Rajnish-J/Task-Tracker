import { headers } from "next/headers";
import { getScopedSession } from "@/lib/auth-scope";
import { redirect } from "next/navigation";

import { auth } from "@/lib/auth";
import { getNotifications, getPendingInvitationStatuses } from "@/lib/team-data";

export type GeneralSettingsUser = {
  name: string;
  email: string;
  image: string | null;
  createdAt: Date | string;
};

export type SessionRow = {
  id: string;
  token: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date | string;
};

export type AccountRow = {
  provider: string;
  createdAt: Date | string;
};

// Everything the shared General settings (account, appearance, notifications)
// need. Task, Health and Finance settings all call this, so the three pages
// show the same account and the same notifications.
export async function getGeneralSettingsData() {
  const hdrs = await headers();
  const session = await getScopedSession(hdrs);
  if (!session) redirect("/login");

  const [sessions, accounts, notifications] = await Promise.all([
    auth.api.listSessions({ headers: hdrs }).catch(() => []),
    auth.api.listUserAccounts({ headers: hdrs }).catch(() => []),
    getNotifications(),
  ]);
  const invitationIds = notifications
    .map((row) => row.payload.invitationId)
    .filter((id): id is string => Boolean(id));
  const invitationStatuses = await getPendingInvitationStatuses(invitationIds);

  return {
    user: {
      name: session.user.name,
      email: session.user.email,
      image: session.user.image ?? null,
      createdAt: session.user.createdAt,
    } satisfies GeneralSettingsUser,
    currentSessionToken: session.session.token,
    sessions: sessions.map((s) => ({
      id: s.id,
      token: s.token,
      userAgent: s.userAgent ?? null,
      ipAddress: s.ipAddress ?? null,
      createdAt: s.createdAt,
    })) satisfies SessionRow[],
    accounts: accounts.map((a) => ({
      provider: a.providerId,
      createdAt: a.createdAt,
    })) satisfies AccountRow[],
    notifications,
    invitationStatuses: Object.fromEntries(invitationStatuses),
  };
}

export type GeneralSettingsData = Awaited<ReturnType<typeof getGeneralSettingsData>>;
