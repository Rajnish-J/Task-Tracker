import Constants from "expo-constants";
import { useQuery } from "@tanstack/react-query";
import { ScrollView, Text, View } from "react-native";

import { ScreenHeader } from "~/components/screen-header";
import { apiGet } from "~/lib/api/client";
import { CHANGELOG } from "~/lib/changelog";
import { useTheme } from "~/theme/theme";
import type { MetaResponse } from "@/lib/api/contracts";

export default function About() {
  const { colors, font } = useTheme();
  const meta = useQuery({ queryKey: ["meta"], queryFn: () => apiGet<MetaResponse>("/meta") });
  const appVersion = Constants.expoConfig?.version ?? "0.0.0";

  return (
    <>
      <ScreenHeader title="About" />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }}>
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 20 }}>Task Tracker</Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>App version {appVersion}</Text>
          <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>
            API version {meta.data ? meta.data.apiVersion : meta.isError ? "unavailable" : "…"}
          </Text>
        </View>
        <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17 }}>{"What's new"}</Text>
        {CHANGELOG.map((r) => (
          <View key={r.version} style={{ gap: 4, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card }}>
            <Text style={{ color: colors.mutedForeground, fontFamily: font.medium, fontSize: 12 }}>
              {`v${r.version} · ${r.date} · ${r.badge}`}
            </Text>
            <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{r.title}</Text>
            {r.details?.map((d) => (
              <Text key={d} style={{ color: colors.mutedForeground, fontFamily: font.regular }}>{`• ${d}`}</Text>
            ))}
          </View>
        ))}
      </ScrollView>
    </>
  );
}
