import { Link } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleButton } from "~/components/google-button";
import { Button, Divider, ErrorText, Field } from "~/components/ui/form";
import { signInWithEmail } from "~/lib/auth/actions";
import { useAuth } from "~/lib/auth/auth-context";
import { useTheme } from "~/theme/theme";

export default function SignIn() {
  const { colors, font } = useTheme();
  const { refresh } = useAuth();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function submit() {
    setBusy(true);
    setMessage("");
    const r = await signInWithEmail({ email, password });
    if (r.ok) await refresh();
    else {
      setErrors(r.fieldErrors);
      setMessage(Object.keys(r.fieldErrors).length ? "" : r.message);
    }
    setBusy(false);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 48, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 26 }}>Sign in</Text>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" error={errors.email} />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" error={errors.password} />
      <ErrorText>{message}</ErrorText>
      <Button title="Sign in" onPress={submit} busy={busy} />
      <Divider />
      <GoogleButton />
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>No account?</Text>
        <Link href="/sign-up" style={{ color: colors.foreground, fontFamily: font.medium }}>
          Sign up
        </Link>
      </View>
    </ScrollView>
  );
}
