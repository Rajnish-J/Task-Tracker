import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { FinanceSettingsView } from "@/components/finance/settings/finance-settings-view";
import { getFinanceAccounts, getFinanceSettings } from "@/lib/finance/data";

export const metadata: Metadata = { title: "Settings" };

export default async function FinanceSettingsPage() {
  const [settings, accounts] = await Promise.all([getFinanceSettings(), getFinanceAccounts()]);
  const active = accounts.filter((account) => account.archivedAt === null);

  return (
    <>
      <FinanceHeader title="Settings" description="Your default account, categories, data and export." />
      <FinanceSettingsView
        accounts={active.map((account) => ({ id: account.id, name: account.name }))}
        defaultAccountId={settings?.defaultAccountId ?? null}
      />
    </>
  );
}
