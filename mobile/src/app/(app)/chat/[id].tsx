import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text } from "react-native";

import { ScreenHeader } from "~/components/screen-header";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useConversation } from "~/lib/chat/conversations";
import { useTheme } from "~/theme/theme";

// A saved conversation; `new` is an empty one.
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, font } = useTheme();
  const q = useConversation(id === "new" ? null : id);

  return (
    <>
      <ScreenHeader title={q.data?.conversation.title ?? "New chat"} />
      {q.isLoading ? <SkeletonRows /> : null}
      {q.isError && !q.data ? <ErrorState message={q.error.message} onRetry={() => void q.refetch()} /> : null}
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
        {q.data?.messages.map((m) => (
          <Text key={m.id} style={{ color: colors.foreground, fontFamily: m.role === "user" ? font.medium : font.regular }}>{m.text}</Text>
        ))}
      </ScrollView>
    </>
  );
}
