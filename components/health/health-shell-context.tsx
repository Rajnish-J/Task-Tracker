"use client";

import * as React from "react";

import { HealthRangeTransitionProvider } from "@/components/health/health-range-transition";
import { HealthTzSync } from "@/components/health/health-tz-sync";

export type HealthShellUser = {
  name: string;
  email: string;
  image: string | null;
};

type HealthShellValue = {
  user: HealthShellUser;
  unreadCount: number;
  // The user's calendar date from the server (getHealthToday); undefined in
  // shells that don't pass it.
  today?: string;
};

const HealthShellContext = React.createContext<HealthShellValue | null>(null);

// Layout-level data (the signed-in user and the unread notification count)
// for client pieces that pages render inside their own HealthHeader, which
// can't receive layout props directly.
export function HealthShellProvider({
  user,
  unreadCount,
  today,
  children,
}: HealthShellValue & { children: React.ReactNode }) {
  const value = React.useMemo(() => ({ user, unreadCount, today }), [user, unreadCount, today]);
  return (
    <HealthShellContext.Provider value={value}>
      <HealthTzSync />
      <HealthRangeTransitionProvider>{children}</HealthRangeTransitionProvider>
    </HealthShellContext.Provider>
  );
}

export function useHealthShell(): HealthShellValue {
  const value = React.useContext(HealthShellContext);
  if (!value) {
    throw new Error("useHealthShell must be used inside HealthShellProvider");
  }
  return value;
}
