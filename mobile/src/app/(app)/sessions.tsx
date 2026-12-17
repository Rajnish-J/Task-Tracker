import { Alert, FlatList, Text, View } from "react-native";

import { ScreenHeader } from "~/components/screen-header";
import { Button, ErrorText } from "~/components/ui/form";
import { useSessionActions, useSessions } from "~/lib/sessions";
import { useTheme } from "~/theme/theme";

const when = (iso: string) => new Date(iso).toLocaleString();

// The devices signed in to this account. Revoking the phone from the web (or
// here, on another device) makes its next request a 401, which lands on sign-in.
export default function Sessions() {
  const { colors, font } = useTheme();
  const q = useSessions();
  const { revoke, revokeOthers } = useSessionActions();
  const sessions = q.data?.sessions ?? [];
  const error = q.error ?? revoke.error ?? revokeOthers.error;

  const confirmOthers = () =>
    Alert.alert("Sign out other devices?", "Every device except this one will need to sign in again.", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out others", style: "destructive", onPress: () => revokeOthers.mutate() },
    ]);

  return (
    <>
      <ScreenHeader title="Signed-in devices" />
      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListHeaderComponent={
          <View style={{ gap: 8, marginBottom: 4 }}>
            <ErrorText>{error?.message}</ErrorText>
            {sessions.some((s) => !s.current) ? (
              <Button title="Sign out other devices" variant="outline" onPress={confirmOthers} busy={revokeOthers.isPending} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center", paddingVertical: 32 }}>
            {q.isLoading ? "Loading…" : "No sessions found."}
          </Text>
        }
        renderItem={({ item: s }) => (
          <View style={{ gap: 6, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
            <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>
              {s.device}
              {s.current ? "  ·  This device" : ""}
            </Text>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>
              {`Last active ${when(s.lastActiveAt)}${s.ipAddress ? ` · ${s.ipAddress}` : ""}`}
            </Text>
            {s.current ? null : (
              <Button title="Sign out" variant="outline" onPress={() => revoke.mutate(s.id)} busy={revoke.isPending && revoke.variables === s.id} />
            )}
          </View>
        )}
      />
    </>
  );
}
