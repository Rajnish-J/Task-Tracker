import * as Linking from "expo-linking";
import { Pressable, Text, View } from "react-native";

import { APP_VERSION } from "~/lib/version/use-version-gate";
import { useTheme } from "~/theme/theme";

export function UpdateScreen({ apkUrl, minAppVersion }: { apkUrl: string | null; minAppVersion?: string }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12, backgroundColor: colors.background }}>
      <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>Update required</Text>
      <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center" }}>
        {`This version (${APP_VERSION}) is no longer supported. Install version ${minAppVersion ?? "the latest"} or newer to continue.`}
      </Text>
      {apkUrl ? (
        <Pressable
          onPress={() => Linking.openURL(apkUrl)}
          style={{ backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10 }}
        >
          <Text style={{ color: colors.primaryForeground, fontFamily: font.medium }}>Download the latest APK</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
