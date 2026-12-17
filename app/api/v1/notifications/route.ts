import { apiHandler } from "@/lib/api/handler";
import { getNotifications, getPendingInvitationStatuses } from "@/lib/team-data";

export const dynamic = "force-dynamic";

// Notifications, with the live status of any invitation they carry so the app
// only offers Accept/Decline while it is still pending.
export const GET = apiHandler({
  handler: async ({ user }) => {
    const notifications = await getNotifications(user.id);
    const invitationIds = notifications
      .map((row) => (row.payload as { invitationId?: string }).invitationId)
      .filter((id): id is string => Boolean(id));
    const statuses = await getPendingInvitationStatuses(invitationIds, user.id);
    return { notifications, invitationStatuses: Object.fromEntries(statuses) };
  },
});
