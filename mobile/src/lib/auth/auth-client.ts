import { expoClient } from "@better-auth/expo/client";
import { createAuthClient } from "better-auth/react";

import { API_URL } from "~/lib/api/client";
import { setToken } from "~/lib/api/token";

import { authStorage } from "./storage";

// Same better-auth endpoints the web uses (/api/auth). The Expo client keeps the
// session cookie in secure storage and handles the Google redirect.
export const authClient = createAuthClient({
  baseURL: API_URL,
  plugins: [expoClient({ scheme: "tasktracker", storagePrefix: "tasktracker-auth", storage: authStorage })],
  fetchOptions: {
    // The bearer plugin returns the token on sign-in; the API client sends it.
    onSuccess: async (ctx) => {
      const token = ctx.response.headers.get("set-auth-token");
      if (token) await setToken(token);
    },
  },
});
