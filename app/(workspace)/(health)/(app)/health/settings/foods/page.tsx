import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { AddCustomFoodButton } from "@/components/health/add-custom-food-button";
import { FoodImportHistory } from "@/components/health/food-import-history";
import { FoodImportPanel } from "@/components/health/food-import-panel";
import { FoodLookupPanel } from "@/components/health/food-lookup-panel";
import { HealthHeader } from "@/components/health/health-header";
import { Button } from "@/components/ui/button";
import { getFoodCatalogSummary, getRecentFoodImportBatches, getRecentFoods } from "@/lib/health/data";
import { getHealthTimeZone } from "@/lib/health/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Food catalog" };

// Import foods, look them up, and review past imports (spec 4 HT-FOOD-04).
export default async function HealthFoodCatalogPage() {
  const [summary, batches, recentFoods, timeZone] = await Promise.all([
    getFoodCatalogSummary(),
    getRecentFoodImportBatches(10),
    getRecentFoods(5),
    getHealthTimeZone(),
  ]);
  const when = new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: timeZone ?? "UTC",
  });

  return (
    <>
      <HealthHeader
        title="Food catalog"
        description="Import foods from a CSV or JSON file, and search what's there."
        breadcrumb={{ label: "Food catalog", parent: { label: "Settings", href: "/health/settings" } }}
        showRange={false}
        actions={<AddCustomFoodButton />}
      />
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <dl className="flex flex-wrap gap-3">
            <Stat label="Catalog foods" value={summary.globalFoods} />
            <Stat label="Your custom foods" value={summary.customFoods} />
          </dl>
          <Button variant="outline" nativeButton={false} render={<Link href="/health/settings/foods/all" />}>
            Browse all foods
            <ChevronRight />
          </Button>
        </div>
        <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
          <FoodImportPanel />
          <FoodLookupPanel recentFoods={recentFoods} />
        </div>
        <FoodImportHistory
          rows={batches.map((batch) => ({
            id: batch.id,
            when: when.format(batch.createdAt),
            fileName: batch.fileName,
            format: batch.format,
            totalRows: batch.totalRows,
            insertedRows: batch.insertedRows,
            updatedRows: batch.updatedRows,
            skippedRows: batch.skippedRows,
            errorRows: batch.errorRows,
            status: batch.status,
          }))}
        />
      </div>
    </>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-card/80 px-4 py-2.5 backdrop-blur">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value.toLocaleString("en-US")}</dd>
    </div>
  );
}
