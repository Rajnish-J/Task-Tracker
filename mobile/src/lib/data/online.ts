import NetInfo from "@react-native-community/netinfo";
import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

export const OFFLINE_MESSAGE = "You're offline. Connect to the internet to save changes.";

let online = true;
const listeners = new Set<() => void>();

// Mirrors the device's connection into TanStack Query and into useIsOnline.
export function startOnlineTracking() {
  return NetInfo.addEventListener((state) => {
    const next = state.isConnected !== false && state.isInternetReachable !== false;
    if (next === online) return;
    online = next;
    onlineManager.setOnline(next);
    listeners.forEach((l) => l());
  });
}

export const isOnline = () => online;
export const useIsOnline = () =>
  useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => void listeners.delete(cb);
    },
    () => online,
  );
