import { Linking, ScrollView, Text, View } from "react-native";

import { parseBlocks, parseInline } from "@/lib/ai/markdown";
import { API_URL } from "~/lib/api/client";
import { useTheme } from "~/theme/theme";

export function Markdown({ text }: { text: string }) {
  const { colors, font } = useTheme();
  const base = { color: colors.foreground, fontFamily: font.regular, fontSize: 15, lineHeight: 22 } as const;

  const inline = (value: string) =>
    parseInline(value).map((part, i) => {
      if (part.kind === "bold") return <Text key={i} style={{ fontFamily: font.bold }}>{part.text}</Text>;
      if (part.kind === "code") return <Text key={i} style={{ fontFamily: "monospace", backgroundColor: colors.muted }}>{part.text}</Text>;
      if (part.kind === "link")
        return (
          <Text
            key={i}
            accessibilityRole="link"
            // A path on the web app opens there.
            onPress={() => void Linking.openURL(new URL(part.href, API_URL).toString())}
            style={{ fontFamily: font.medium, textDecorationLine: "underline" }}
          >
            {part.text}
          </Text>
        );
      return part.text;
    });

  return (
    <View style={{ gap: 8 }}>
      {parseBlocks(text).map((block, i) => {
        if (block.kind === "heading") return <Text key={i} style={[base, { fontFamily: font.bold }]}>{inline(block.text)}</Text>;
        if (block.kind === "quote")
          return (
            <View key={i} style={{ borderLeftWidth: 2, borderLeftColor: colors.border, paddingLeft: 10 }}>
              <Text style={[base, { color: colors.mutedForeground }]}>{inline(block.lines.join("\n"))}</Text>
            </View>
          );
        if (block.kind === "list")
          return (
            <View key={i} style={{ gap: 2 }}>
              {block.items.map((item, j) => (
                <View key={j} style={{ flexDirection: "row", gap: 8 }}>
                  <Text style={[base, { color: colors.mutedForeground }]}>{block.ordered ? `${j + 1}.` : "•"}</Text>
                  <Text selectable style={[base, { flex: 1 }]}>{inline(item)}</Text>
                </View>
              ))}
            </View>
          );
        if (block.kind === "table")
          return (
            <ScrollView key={i} horizontal>
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8 }}>
                {[block.header, ...block.rows].map((row, r) => (
                  <View key={r} style={{ flexDirection: "row", borderTopWidth: r ? 1 : 0, borderTopColor: colors.border }}>
                    {block.header.map((_, c) => (
                      <Text key={c} style={[base, { width: 130, padding: 8, fontSize: 13, textAlign: block.align[c] ?? "left", fontFamily: r ? font.regular : font.bold }]}>
                        {inline(row[c] ?? "")}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        return <Text key={i} selectable style={base}>{inline(block.lines.join("\n"))}</Text>;
      })}
    </View>
  );
}
