import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Upload } from "lucide-react";

import { AddCustomFoodButton } from "@/components/health/add-custom-food-button";
import { AccountSettings } from "@/components/settings/account-settings";
import { NotificationsSettings } from "@/components/settings/notifications-settings";
import { getGeneralSettingsData } from "@/lib/general-settings-data";
import { HealthHeader } from "@/components/health/health-header";
import { HealthSettingsView } from "@/components/health/health-settings-view";
import { parseHealthSettingsTab } from "@/lib/health/settings-tabs";
import { Button } from "@/components/ui/button";
import { storedTargets } from "@/lib/health/calculations";
import type { ActivityLevel, HealthGoal, Sex } from "@/lib/health/constants";
import { getHealthProfile, getLatestBodyMetric } from "@/lib/health/data";
import { getHealthToday } from "@/lib/health/today";
import { recalcHint, recalculationPreview, toPrefill } from "@/lib/health/view-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Settings" };

// Account, profile, goal, activity, targets, units and data (spec 3 HT-METRIC-05).
// Personal-only: there is no team variant of this page.
export default async function HealthSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const [profile, latest, today, general] = await Promise.all([
    getHealthProfile(),
    getLatestBodyMetric(),
    getHealthToday(),
    getGeneralSettingsData(),
  ]);
  if (!profile) redirect("/health/onboarding");

  return (
    <>
      <HealthHeader
        title="Settings"
        description="General settings shared with every tracker, plus your body profile, targets, units and food catalog."
        showRange={false}
        actions={
          <>
            <AddCustomFoodButton />
            <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/health/settings/foods" />}>
              <Upload />
              Import foods
            </Button>
          </>
        }
      />
      <HealthSettingsView
        initialTab={parseHealthSettingsTab(tab)}
        generalSlot={
          <AccountSettings
            user={general.user}
            currentSessionToken={general.currentSessionToken}
            sessions={general.sessions}
            accounts={general.accounts}
          />
        }
        notificationsSlot={
          <NotificationsSettings
            notifications={general.notifications}
            invitationStatuses={general.invitationStatuses}
          />
        }
        data={{
          today,
          version: profile.updatedAt.toISOString(),
          profile: {
            dateOfBirth: profile.dateOfBirth,
            sex: profile.sex as Sex,
            heightCm: profile.heightCm,
            currentWeightKg: profile.currentWeightKg,
            goal: profile.goal as HealthGoal,
            targetWeightKg: profile.targetWeightKg,
            weeklyRateKg: profile.weeklyRateKg,
            activityLevel: profile.activityLevel as ActivityLevel,
            unitSystem: profile.unitSystem,
          },
          targets: storedTargets(profile),
          preview: recalculationPreview(profile, today),
          latest: toPrefill(latest),
          recalc: recalcHint(profile, today),
        }}
      />
    </>
  );
}
