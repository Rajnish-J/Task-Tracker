import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { apiGet, apiPost } from "~/lib/api/client";
import { useApiMutation } from "~/lib/data/use-api-mutation";

export const POLL_MS = 15_000;

export type NotificationType = "team_invite" | "invite_accepted" | "invite_declined" | "member_removed" | "team_deleted";
export type NotificationItem = {
  id: string;
  type: string;
  payload: { teamId?: string; teamName?: string; invitationId?: string; actorName?: string; actorEmail?: string };
  readAt: string | null;
  createdAt: string;
};
export type NotificationsResponse = { notifications: NotificationItem[]; invitationStatuses: Record<string, string> };

// Same wording as the web's notifications list.
export function messageFor(item: NotificationItem): string {
  const actor = item.payload.actorName || item.payload.actorEmail || "Someone";
  const team = item.payload.teamName || "a team";
  switch (item.type) {
    case "team_invite": return `${actor} invited you to join ${team}.`;
    case "invite_accepted": return `${actor} accepted your invitation to ${team}.`;
    case "invite_declined": return `${actor} declined your invitation to ${team}.`;
    case "member_removed": return `You were removed from ${team} by ${actor}.`;
    case "team_deleted": return `${team} was deleted by ${actor}.`;
    default: return "You have a new notification.";
  }
}

// True while the app is in the foreground, so polling stops in the background.
export function useAppActive() {
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => setActive(s === "active"));
    return () => sub.remove();
  }, []);
  return active;
}

export const pollInterval = (active: boolean) => (active ? POLL_MS : false);

export function useNotifications() {
  const active = useAppActive();
  return useQuery({
    queryKey: ["notifications"],
    queryFn: () => apiGet<NotificationsResponse>("/notifications"),
    refetchInterval: pollInterval(active),
    staleTime: 0,
  });
}

export function useUnreadCount() {
  const active = useAppActive();
  const q = useQuery({
    queryKey: ["notifications", "unread-count"],
    queryFn: () => apiGet<{ count: number }>("/notifications/unread-count"),
    refetchInterval: pollInterval(active),
    staleTime: 0,
  });
  return q.data?.count ?? 0;
}

export function useNotificationActions() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const respond = useApiMutation(
    ({ invitationId, accept }: { invitationId: string; accept: boolean }) => apiPost(`/invitations/${invitationId}/respond`, { accept }),
    {
      onSuccess: () => {
        void refresh();
        // Accepting adds a team, so the space switcher needs it.
        void queryClient.invalidateQueries({ queryKey: ["teams"] });
      },
    },
  );
  const markRead = useApiMutation((id: string) => apiPost(`/notifications/${id}/read`), { onSuccess: refresh });
  const markAllRead = useApiMutation(() => apiPost("/notifications/read-all"), { onSuccess: refresh });
  return { respond, markRead, markAllRead };
}
