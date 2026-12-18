import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

import type { MeResponse } from "@/lib/api/contracts";
import { setUnauthorizedHandler } from "~/lib/api/client";
import { wipeCache } from "~/lib/data/query-client";
import { cancelReminders } from "~/lib/reminders/sync";

import { restoreSession, signOutEverywhere } from "./actions";
import { hydrateAuthStorage } from "./storage";

type AuthState =
  | { status: "loading" }
  | { status: "signedOut" }
  | { status: "signedIn"; user: MeResponse };

type Auth = {
  state: AuthState;
  // Re-read /me after a sign-in.
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const user = await restoreSession();
    setState(user ? { status: "signedIn", user } : { status: "signedOut" });
  }, []);

  useEffect(() => {
    // A 401 anywhere (including a session revoked from the web) lands on sign-in.
    setUnauthorizedHandler(() => {
      setState({ status: "signedOut" });
      void wipeCache();
      void cancelReminders();
    });
    void hydrateAuthStorage().then(refresh);
  }, [refresh]);

  const signOut = useCallback(async () => {
    await signOutEverywhere();
    setState({ status: "signedOut" });
  }, []);

  const value = useMemo(() => ({ state, refresh, signOut }), [state, refresh, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth must be used inside AuthProvider");
  return v;
}
