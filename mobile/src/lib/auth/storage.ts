import * as SecureStore from "expo-secure-store";

// better-auth's Expo client reads storage synchronously, so keep the values in
// memory and write them through to SecureStore. Call hydrateAuthStorage() once
// before the first auth call.
const KEYS = ["tasktracker-auth_cookie", "tasktracker-auth_session_data"];
const mem = new Map<string, string>();
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");

export async function hydrateAuthStorage() {
  for (const k of KEYS) {
    const v = await SecureStore.getItemAsync(safe(k));
    if (v) mem.set(k, v);
  }
}

export const authStorage = {
  getItem: (key: string) => mem.get(key) ?? null,
  setItem: (key: string, value: string) => {
    mem.set(key, value);
    // SecureStore values are small; the Expo client chunks big ones itself.
    return SecureStore.setItemAsync(safe(key), value);
  },
};

export async function clearAuthStorage() {
  mem.clear();
  for (const k of KEYS) await SecureStore.deleteItemAsync(safe(k));
}

export const readAuthCookie = () => mem.get("tasktracker-auth_cookie") ?? null;
