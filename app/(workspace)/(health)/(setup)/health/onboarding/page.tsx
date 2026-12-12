import type { Metadata } from "next";
import { UserRound } from "lucide-react";

import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Set up your profile" };

// Placeholder: the four-step wizard arrives in spec 3 (HT-METRIC-01).
export default function HealthOnboardingPage() {
  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Set up your health profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          A few details about you, your goal and your activity level set your daily targets.
        </p>
      </div>
      <HealthPagePlaceholder
        icon={UserRound}
        title="Profile setup is on its way"
        message="The onboarding wizard arrives in spec 3. Once your profile is complete you'll land on the health dashboard."
      />
    </>
  );
}
