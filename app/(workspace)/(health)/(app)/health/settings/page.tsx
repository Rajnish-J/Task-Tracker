import type { Metadata } from "next";
import Link from "next/link";
import { Settings, Upload } from "lucide-react";

import { HealthHeader } from "@/components/health/health-header";
import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Settings" };

export default function HealthSettingsPage() {
  return (
    <>
      <HealthHeader
        title="Settings"
        description="Your profile, daily targets, units and food catalog."
        showRange={false}
        actions={
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/health/settings/foods" />}>
            <Upload />
            Import foods
          </Button>
        }
      />
      <HealthPagePlaceholder
        icon={Settings}
        accent="slate"
        message="Profile, target and unit settings arrive in spec 3."
      />
    </>
  );
}
