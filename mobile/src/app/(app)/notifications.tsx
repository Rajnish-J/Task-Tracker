import { FlatList, Pressable, RefreshControl, Text, View } from "react-native";

import { ScreenHeader } from "~/components/screen-header";
import { Button, ErrorText } from "~/components/ui/form";
import { messageFor, useNotificationActions, useNotifications, type NotificationItem } from "~/lib/notifications";
import { useTheme } from "~/theme/theme";

export default function Notifications() {
  const { colors, font } = useTheme();
  const q = useNotifications();
  const { respond, markRead, markAllRead } = useNotificationActions();
  const items = q.data?.notifications ?? [];
  const statuses = q.data?.invitationStatuses ?? {};
  const error = respond.error ?? markRead.error ?? markAllRead.error;

  const row = ({ item }: { item: NotificationItem }) => {
    const invitationId = item.payload.invitationId;
    const pending = item.type === "team_invite" && invitationId && statuses[invitationId] === "pending";
    const resolved = item.type === "team_invite" && invitationId && statuses[invitationId] && statuses[invitationId] !== "pending";
    return (
      <Pressable
        onPress={() => !item.readAt && markRead.mutate(item.id)}
        style={{ gap: 8, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: item.readAt ? colors.background : colors.card }}
      >
        <Text style={{ color: colors.foreground, fontFamily: item.readAt ? font.regular : font.medium }}>{messageFor(item)}</Text>
        {pending ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Button title="Accept" onPress={() => respond.mutate({ invitationId, accept: true })} busy={respond.isPending} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Decline" variant="outline" onPress={() => respond.mutate({ invitationId, accept: false })} busy={respond.isPending} />
            </View>
          </View>
        ) : null}
        {resolved ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textTransform: "capitalize" }}>{statuses[invitationId]}</Text> : null}
      </Pressable>
    );
  };

  return (
    <>
      <ScreenHeader title="Notifications" />
      <FlatList
        data={items}
        keyExtractor={(n) => n.id}
        renderItem={row}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
        ListHeaderComponent={
          <View style={{ gap: 8, marginBottom: 4 }}>
            <ErrorText>{error?.message}</ErrorText>
            {items.some((n) => !n.readAt) ? <Button title="Mark all as read" variant="outline" onPress={() => markAllRead.mutate()} busy={markAllRead.isPending} /> : null}
          </View>
        }
        ListEmptyComponent={
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center", paddingVertical: 32 }}>
            {q.isLoading ? "Loading…" : "No notifications yet. Team invitations and updates will show up here."}
          </Text>
        }
      />
    </>
  );
}
