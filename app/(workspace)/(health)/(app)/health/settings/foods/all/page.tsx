import type { Metadata } from "next";

import { FoodBrowserPage } from "@/components/health/food-browser-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "All foods" };

// Browse every food the user can log; ?food=<id> opens its nutrients.
export default function HealthAllFoodsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <FoodBrowserPage searchParams={searchParams} />;
}
