import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";

import { HealthShell } from "@/components/health/health-shell";
import { getHealthProfile } from "@/lib/health/data";
import { requireHealthSession } from "@/lib/health/session";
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
export default async function HealthLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await requireHealthSession();
  const [profile, unreadCount] = await Promise.all([
    getHealthProfile(),
    getUnreadNotificationCount(),
  ]);

  if (HEALTH_ONBOARDING_REQUIRED && !profile?.onboardingCompletedAt) {
    redirect("/health/onboarding");
  }

  return (
    <HealthShell
      user={{
        name: session.user.name,
        email: session.user.email,
        image: session.user.image ?? null,
      }}
      unreadCount={unreadCount}
    >
      {children}
    </HealthShell>
  );
}
