import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { PreferencesBoot } from "@/components/preferences-boot";
import { HealthAddProvider } from "@/components/health/health-add-provider";
import { HealthShell } from "@/components/health/health-shell";
import { getBurnWeight, getHealthProfile, getLatestBodyMetric, getRecentFoods } from "@/lib/health/data";
import { requireHealthSession } from "@/lib/health/session";
import { getHealthToday } from "@/lib/health/today";
import { toPrefill } from "@/lib/health/view-data";
import { getUnreadNotificationCount } from "@/lib/team-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Health Tracker", template: "%s · Health Tracker" },
};

// Lets the bottom bar pad itself for the iPhone home indicator
// (env(safe-area-inset-bottom) is 0 without it).
export const viewport: Viewport = { viewportFit: "cover" };

// Users without a completed profile are sent to the onboarding wizard
// (spec 3 HT-METRIC-01). Spec 2 shipped this off while onboarding was a
// placeholder.
const HEALTH_ONBOARDING_REQUIRED = true;

// Every health page except onboarding. Onboarding lives in the sibling (setup)
// group: a layout can't see the pathname, so a single layout couldn't exempt
// /health/onboarding from its own redirect without looping.
//
// Personal-only: no teamId is read and no team/chat data is loaded.
//
// The add provider (spec 9) lives here so every page shares one add dialog
// and `?add=` works on any page. Its loaders are cache()d, so a page that
// reads the same data doesn't query twice.
export default async function HealthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireHealthSession();
  const [profile, unreadCount, cookieStore] = await Promise.all([
    getHealthProfile(),
    getUnreadNotificationCount(session.user.id),
    cookies(),
  ]);

  // The onboarding redirect wins over any `?add=`.
  if (HEALTH_ONBOARDING_REQUIRED && !profile?.onboardingCompletedAt) {
    redirect("/health/onboarding");
  }

  const [today, burnWeight, recentFoods, latest] = await Promise.all([
    getHealthToday(),
    getBurnWeight(),
    getRecentFoods(),
    getLatestBodyMetric(),
  ]);

  const shell = (
    <HealthShell
      user={{
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
      }}
      unreadCount={unreadCount}
      today={today}
      // The sidebar's own cookie: open unless it was last closed.
      defaultRailOpen={cookieStore.get("sidebar_state")?.value !== "false"}
    >
      <HealthAddProvider data={{ today, burnWeight, recentFoods, latestWeighIn: toPrefill(latest) }}>
        {children}
      </HealthAddProvider>
    </HealthShell>
  );

  return <PreferencesBoot>{shell}</PreferencesBoot>;
}
