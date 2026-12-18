import * as Notifications from "expo-notifications";
import { useRouter, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

import { queryClient } from "~/lib/data/query-client";
import { useSpace } from "~/lib/space/space-context";

import { syncReminders } from "./sync";

// Show reminders that fire while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const DEBOUNCE_MS = 1500;

// Reschedules at app open, on return to the foreground and after any saved
// change, and opens the right screen when a reminder is tapped.
export function useReminders() {
  const router = useRouter();
  const { setTeamId } = useSpace();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);

  useEffect(() => {
    void syncReminders();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const app = AppState.addEventListener("change", (state) => {
      if (state === "active") void syncReminders();
    });
    const unsubscribe = queryClient.getMutationCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      clearTimeout(timer);
      timer = setTimeout(() => void syncReminders(), DEBOUNCE_MS);
    });
    return () => {
      clearTimeout(timer);
      app.remove();
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!response) return;
    const { identifier, content } = response.notification.request;
    const key = `${identifier}@${response.notification.date}`;
    if (handled.current === key) return;
    handled.current = key;
    const data = content.data as { url?: string; teamId?: string | null };
    Notifications.clearLastNotificationResponse();
    if (!data.url) return;
    if (data.teamId !== undefined) setTeamId(data.teamId);
    router.push(data.url as Href);
  }, [response, router, setTeamId]);
}
