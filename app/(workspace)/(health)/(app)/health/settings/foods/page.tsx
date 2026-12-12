import type { Metadata } from "next";
import { Upload } from "lucide-react";

import { HealthHeader } from "@/components/health/health-header";
import { HealthPagePlaceholder } from "@/components/health/health-page-placeholder";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Food catalog" };

export default function HealthFoodCatalogPage() {
  return (
    <>
      <HealthHeader
        title="Food catalog"
        description="Import foods from a CSV or JSON file."
        breadcrumb={{ label: "Food catalog", parent: { label: "Settings", href: "/health/settings" } }}
        showRange={false}
      />
      <HealthPagePlaceholder
        icon={Upload}
        accent="slate"
        message="The food catalog import arrives in spec 4."
      />
    </>
  );
}
