import type { Metadata } from "next";

import { AccountSettings } from "@/components/settings/account-settings";
import { NotificationsSettings } from "@/components/settings/notifications-settings";
import { getGeneralSettingsData } from "@/lib/general-settings-data";
import { parseFinanceSettingsTab } from "@/lib/finance/settings-tabs";
import { FinanceHeader } from "@/components/finance/finance-header";
import { ExportCard } from "@/components/finance/settings/export-card";
import { FinanceSettingsView } from "@/components/finance/settings/finance-settings-view";
import { getFinanceAccounts, getFinanceSettings, getLedgerStart } from "@/lib/finance/data";
import { getFinanceToday } from "@/lib/finance/today";

export const metadata: Metadata = { title: "Settings" };

export default async function FinanceSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const [settings, accounts, start, today, general] = await Promise.all([
    getFinanceSettings(),
    getFinanceAccounts(),
    getLedgerStart(),
    getFinanceToday(),
    getGeneralSettingsData(),
  ]);
  const active = accounts.filter((account) => account.archivedAt === null);

  return (
    <>
      <FinanceHeader title="Settings" description="General settings shared with every tracker, plus your default account, categories, data and export." />
      <FinanceSettingsView
        accounts={active.map((account) => ({ id: account.id, name: account.name }))}
        defaultAccountId={settings?.defaultAccountId ?? null}
        initialTab={parseFinanceSettingsTab(tab)}
        generalSlot={
          <AccountSettings
            user={general.user}
            currentSessionToken={general.currentSessionToken}
            sessions={general.sessions}
            accounts={general.accounts}
          />
        }
        notificationsSlot={
          <NotificationsSettings
            notifications={general.notifications}
            invitationStatuses={general.invitationStatuses}
          />
        }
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
