"use client";

import * as React from "react";

import type { AccountMenuUser } from "@/components/account-menu";
import { HealthTzSync } from "@/components/health/health-tz-sync";

export type FinanceShellUser = AccountMenuUser;

type FinanceShellValue = {
  user: FinanceShellUser;
  unreadCount: number;
  // The user's "today" (YYYY-MM-DD in their timezone), so client pieces such
  // as the month picker agree with the server on the current month.
  today: string;
  // Some budget is over 100% this month (spec 8 FT-BUDGET-03): the Budgets
  // links in the rail and dock get a dot.
  overBudget: boolean;
};

const FinanceShellContext = React.createContext<FinanceShellValue | null>(null);

// Layout-level data (the signed-in user, the unread notification count and
// today's date) for client pieces that pages render inside their own
// FinanceHeader, which can't receive layout props directly.
//
// HealthTzSync keeps the shared timezone cookie current, so "today" and the
// current month follow the user's zone in finance too.
export function FinanceShellProvider({
  user,
  unreadCount,
  today,
  overBudget,
  children,
}: FinanceShellValue & { children: React.ReactNode }) {
  const value = React.useMemo(() => ({ user, unreadCount, today, overBudget }), [user, unreadCount, today, overBudget]);
  return (
    <FinanceShellContext.Provider value={value}>
      <HealthTzSync />
      {children}
    </FinanceShellContext.Provider>
  );
}

export function useFinanceShell(): FinanceShellValue {
  const value = React.useContext(FinanceShellContext);
  if (!value) {
    throw new Error("useFinanceShell must be used inside FinanceShellProvider");
  }
  return value;
}
