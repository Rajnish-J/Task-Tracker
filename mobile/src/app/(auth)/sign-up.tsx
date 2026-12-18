import { Link } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { GoogleButton } from "~/components/google-button";
import { Button, Divider, ErrorText, Field } from "~/components/ui/form";
import { signUpWithEmail } from "~/lib/auth/actions";
import { useAuth } from "~/lib/auth/auth-context";
import { useTheme } from "~/theme/theme";

export default function SignUp() {
  const { colors, font } = useTheme();
  const { refresh } = useAuth();
  const insets = useSafeAreaInsets();
  const [v, setV] = useState({ name: "", email: "", password: "", confirmPassword: "" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (k: keyof typeof v) => (t: string) => setV((s) => ({ ...s, [k]: t }));

  async function submit() {
    setBusy(true);
    setMessage("");
    const r = await signUpWithEmail(v);
    if (r.ok) await refresh();
    else {
      setErrors(r.fieldErrors);
      setMessage(Object.keys(r.fieldErrors).length ? "" : r.message);
    }
    setBusy(false);
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 24, paddingTop: insets.top + 32, gap: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 26 }}>Create account</Text>
      <Field label="Name" value={v.name} onChangeText={set("name")} autoCapitalize="words" error={errors.name} />
      <Field label="Email" value={v.email} onChangeText={set("email")} keyboardType="email-address" error={errors.email} />
      <Field label="Password" value={v.password} onChangeText={set("password")} secureTextEntry error={errors.password} />
      <Field label="Confirm password" value={v.confirmPassword} onChangeText={set("confirmPassword")} secureTextEntry error={errors.confirmPassword} />
      <ErrorText>{message}</ErrorText>
      <Button title="Sign up" onPress={submit} busy={busy} />
      <Divider />
      <GoogleButton />
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 4 }}>
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>Have an account?</Text>
        <Link href="/sign-in" style={{ color: colors.foreground, fontFamily: font.medium }}>Sign in</Link>
      </View>
    </ScrollView>
  );
}
