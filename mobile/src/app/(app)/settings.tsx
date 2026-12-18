import { useRouter } from "expo-router";
import { useState } from "react";
import { Alert, ScrollView, Text } from "react-native";

import { ChatSettings } from "~/components/chat/settings";
import { ReminderSettingsSection } from "~/components/reminders/settings";
import { ScreenHeader } from "~/components/screen-header";
import { Choice, Section } from "~/components/ui/choice";
import { Button, ErrorText, Field } from "~/components/ui/form";
import { deleteAccount } from "~/lib/auth/actions";
import { useAuth } from "~/lib/auth/auth-context";
import { usePreferences, useUpdatePreferences } from "~/lib/preferences";
import { useTheme } from "~/theme/theme";

const PRIORITIES = ["LOW", "MEDIUM", "HIGH", "URGENT"] as const;

export default function Settings() {
  const { colors, font } = useTheme();
  const { signOut } = useAuth();
  const router = useRouter();
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [message, setMessage] = useState("");
  const p = prefs.data;

  function confirmDelete() {
    Alert.alert("Delete account?", "This permanently deletes your account and all your data.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setDeleting(true);
          const r = await deleteAccount(password || undefined);
          setDeleting(false);
          if (!r.ok) return setMessage(r.message);
          await signOut();
        },
      },
    ]);
  }

  return (
    <>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        {prefs.isError ? <ErrorText>{"Couldn't load your settings."}</ErrorText> : null}
        {update.error ? <ErrorText>{update.error.message}</ErrorText> : null}

        <Section title="General">
          <Choice
            label="Week starts on"
            value={p?.weekStartsOn ?? 1}
            options={[{ value: 1, label: "Monday" }, { value: 0, label: "Sunday" }]}
            onChange={(weekStartsOn) => update.mutate({ weekStartsOn })}
          />
          <Choice
            label="Default task priority"
            value={p?.taskDefaults.priority ?? "MEDIUM"}
            options={PRIORITIES.map((v) => ({ value: v, label: v[0] + v.slice(1).toLowerCase() }))}
            onChange={(priority) => update.mutate({ taskDefaults: { priority: priority as (typeof PRIORITIES)[number] } })}
          />
        </Section>

        <Section title="Appearance">
          <Choice
            label="Theme"
            value={p?.theme ?? "system"}
            options={[{ value: "light", label: "Light" }, { value: "dark", label: "Dark" }, { value: "system", label: "System" }]}
            onChange={(theme) => update.mutate({ theme })}
          />
          <Choice
            label="Font"
            value={p?.font ?? "ubuntu"}
            options={[{ value: "ubuntu", label: "Ubuntu" }, { value: "poppins", label: "Poppins" }]}
            onChange={(f) => update.mutate({ font: f as "ubuntu" | "poppins" })}
          />
        </Section>

        <ChatSettings />

        <ReminderSettingsSection />

        <Section title="Notifications">
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>
            Team invitations and updates appear in your notifications list.
          </Text>
          <Button title="Open notifications" variant="outline" onPress={() => router.push("/notifications")} />
        </Section>

        <Section title="Delete account">
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>
            Enter your password to confirm (leave it empty if you signed up with Google).
          </Text>
          <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
          <ErrorText>{message}</ErrorText>
          <Button title="Delete my account" variant="destructive" onPress={confirmDelete} busy={deleting} />
        </Section>
      </ScrollView>
    </>
  );
}
