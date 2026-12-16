import { NotificationsList } from "@/components/notifications-list";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { GeneralSettingsData } from "@/lib/general-settings-data";

// Team invitations and membership updates, the same list in every tracker.
export function NotificationsSettings({
  notifications,
  invitationStatuses,
}: Pick<GeneralSettingsData, "notifications" | "invitationStatuses">) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Notifications</CardTitle>
        <CardDescription>
          Team invitations and membership updates. Accept or decline invites right here.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <NotificationsList notifications={notifications} invitationStatuses={invitationStatuses} />
      </CardContent>
    </Card>
  );
}
