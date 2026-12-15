import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SetupWizard, type SetupCategoryPreview } from "@/components/finance/setup/setup-wizard";
import { getFinanceSettings } from "@/lib/finance/data";
import { categoryKey, DEFAULT_CATEGORIES } from "@/lib/finance/default-categories";
import { getFinanceToday } from "@/lib/finance/today";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Set up finance" };

// First-run setup (spec 11 FT-SET-01). Lives in the (setup) group so
// the (app) layout's "setup incomplete → here" redirect never runs on it.
export default async function FinanceSetupPage() {
  const settings = await getFinanceSettings();
  if (settings?.setupCompletedAt) redirect("/finance");
  const today = await getFinanceToday();
  const categories: SetupCategoryPreview[] = DEFAULT_CATEGORIES.map((category) => ({
    key: categoryKey(category.kind, category.name),
    kind: category.kind,
    name: category.name,
    icon: category.icon,
    subcategories: [...category.subcategories],
  }));

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Set up your finances</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your currency, accounts and opening balances, so every month carries forward correctly.
        </p>
      </div>
      <SetupWizard today={today} categories={categories} />
    </>
  );
}
