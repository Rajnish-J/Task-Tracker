import type { Metadata } from "next";
import { Gauge } from "lucide-react";

import { HealthHeader } from "@/components/health/health-header";
import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Dashboard" };

export default function HealthDashboardPage() {
  return (
    <>
      <HealthHeader title="Dashboard" description="Your nutrition, hydration, activity and weight at a glance." />
      <HealthPagePlaceholder
        icon={Gauge}
        message="Summary cards and charts for every metric arrive in spec 8. Use the rail to open each metric page."
      />
    </>
  );
}
