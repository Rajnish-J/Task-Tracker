import { NotificationsSettings } from "@/components/settings/notifications-settings";
import { SettingsView } from "@/components/settings-view";
import { getCurrentUserId } from "@/lib/auth-session";
import { personalSpace } from "@/lib/db/mutations";
import { getTags } from "@/lib/data";
import { getGeneralSettingsData } from "@/lib/general-settings-data";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const [general, tags] = await Promise.all([getGeneralSettingsData(), getTags(personalSpace(await getCurrentUserId()))]);

  return (
    <SettingsView
      user={general.user}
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
