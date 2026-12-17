import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { PreferencesBoot } from "@/components/preferences-boot";
import { FinanceShell } from "@/components/finance/finance-shell";
import { getFinanceSettings, getHasOverBudget, getTransactionFormData, runAutoRecurring } from "@/lib/finance/data";
import { requireFinanceSession } from "@/lib/finance/session";
import { getFinanceToday } from "@/lib/finance/today";
import { getUnreadNotificationCount } from "@/lib/team-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Finance Tracker", template: "%s · Finance Tracker" },
};

// Lets the dock pad itself for the iPhone home indicator
// (env(safe-area-inset-bottom) is 0 without it).
export const viewport: Viewport = { viewportFit: "cover" };

// Users without completed setup (FinanceSettings.setupCompletedAt) are sent
// to /finance/setup (spec 11). The wizard lives in the sibling (setup) group, so
// this redirect never runs on it.
const FINANCE_SETUP_REQUIRED = true;

// Every finance page except setup, which lives in the sibling (setup) group:
// a layout can't see the pathname, so a single layout couldn't exempt
// /finance/setup from its own redirect without looping.
//
// Personal-only: no teamId is read and no team or chat data is loaded.
export default async function FinanceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireFinanceSession();
  const today = await getFinanceToday();
  // Auto-mode rules post themselves when the module is opened (no cron). It
  // runs before the form data and budget flag are read, so they include it.
  await runAutoRecurring(today);
  const [settings, unreadCount, cookieStore, formData, overBudget] = await Promise.all([
    getFinanceSettings(),
    getUnreadNotificationCount(session.user.id),
    cookies(),
    getTransactionFormData(today),
    getHasOverBudget(today),
  ]);

  if (FINANCE_SETUP_REQUIRED && !settings?.setupCompletedAt) {
    redirect("/finance/setup");
  }

  return (
    <PreferencesBoot>
      <FinanceShell
        user={{
          name: session.user.name,
          email: session.user.email,
          image: session.user.image ?? null,
        }}
        unreadCount={unreadCount}
        today={today}
        overBudget={overBudget}
        formData={formData}
        // The sidebar's own cookie: open unless it was last closed.
        defaultRailOpen={cookieStore.get("sidebar_state")?.value !== "false"}
      >
        {children}
      </FinanceShell>
    </PreferencesBoot>
  );
}
