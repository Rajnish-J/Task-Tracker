import { NotificationsSettings } from "@/components/settings/notifications-settings";
import { SettingsView } from "@/components/settings-view";
import { getTags } from "@/lib/data";
import { getGeneralSettingsData } from "@/lib/general-settings-data";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [general, tags] = await Promise.all([getGeneralSettingsData(), getTags()]);

  return (
    <SettingsView
      user={general.user}
      currentSessionToken={general.currentSessionToken}
      sessions={general.sessions}
      accounts={general.accounts}
      tags={tags}
      notificationsSlot={
        <NotificationsSettings
          notifications={general.notifications}
          invitationStatuses={general.invitationStatuses}
        />
      }
    />
  );
}
