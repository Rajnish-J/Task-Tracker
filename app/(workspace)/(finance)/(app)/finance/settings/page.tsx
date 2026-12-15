import type { Metadata } from "next";

import { FinanceHeader } from "@/components/finance/finance-header";
import { ExportCard } from "@/components/finance/settings/export-card";
import { FinanceSettingsView } from "@/components/finance/settings/finance-settings-view";
import { getFinanceAccounts, getFinanceSettings, getLedgerStart } from "@/lib/finance/data";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Settings" };

export default async function FinanceSettingsPage() {
  const [settings, accounts, start, today] = await Promise.all([
    getFinanceSettings(),
    getFinanceAccounts(),
    getLedgerStart(),
    getFinanceToday(),
  ]);
  const active = accounts.filter((account) => account.archivedAt === null);

  return (
    <>
      <FinanceHeader title="Settings" description="Your default account, categories, data and export." />
      <FinanceSettingsView
        accounts={active.map((account) => ({ id: account.id, name: account.name }))}
        defaultAccountId={settings?.defaultAccountId ?? null}
      >
        <ExportCard
          today={today}
          start={start}
          accounts={accounts.map((account) => ({
            id: account.id,
            name: account.name,
            archived: account.archivedAt !== null,
          }))}
        />
      </FinanceSettingsView>
    </>
  );
}
