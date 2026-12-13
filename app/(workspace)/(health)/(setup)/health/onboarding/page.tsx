import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { OnboardingWizard } from "@/components/health/onboarding-wizard";
import { getHealthProfile } from "@/lib/health/data";
import { getHealthToday } from "@/lib/health/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Set up your profile" };

// First-run wizard (spec 3 HT-METRIC-01). Lives in the (setup) group so the
// (app) layout's "profile incomplete → onboarding" redirect never runs here.
export default async function HealthOnboardingPage() {
  const [profile, today] = await Promise.all([getHealthProfile(), getHealthToday()]);
  if (profile?.onboardingCompletedAt) redirect("/health");

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Set up your health profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A few details about you, your goal and your activity level set your daily targets.
        </p>
      </div>
      <OnboardingWizard
        today={today}
        profile={
          profile
            ? {
                dateOfBirth: profile.dateOfBirth,
                sex: profile.sex,
                heightCm: profile.heightCm,
                currentWeightKg: profile.currentWeightKg,
                targetWeightKg: profile.targetWeightKg,
                goal: profile.goal,
                weeklyRateKg: profile.weeklyRateKg,
                activityLevel: profile.activityLevel,
              }
            : null
        }
      />
    </>
  );
}
