import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { FinancePagePlaceholder } from "@/components/finance/finance-page-placeholder";
import { getFinanceSettings } from "@/lib/finance/data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Set up finance" };

// First-run setup (spec 11 builds the wizard). Lives in the (setup) group so
// the (app) layout's "setup incomplete → here" redirect never runs on it.
export default async function FinanceSetupPage() {
  const settings = await getFinanceSettings();
  if (settings?.setupCompletedAt) redirect("/finance");

  return (
    <>
      <div className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Set up your finances</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your currency, accounts and opening balances, so every month carries forward correctly.
        </p>
      </div>
      <FinancePagePlaceholder message="The setup wizard arrives with spec 11." />
    </>
  );
}
