import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import type { ConversationSummary } from "@/lib/ai/chat-types";
import { ScreenHeader } from "~/components/screen-header";
import { Button, ErrorText } from "~/components/ui/form";
import { TextField } from "~/components/ui/inputs";
import { DataList } from "~/components/ui/list";
import { BottomSheet, useOverlays } from "~/components/ui/overlays";
import { useConversationActions, useConversations } from "~/lib/chat/conversations";
import { Ellipsis } from "~/theme/icons";
import { useTheme } from "~/theme/theme";

export default function Chats() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const { confirm, toast } = useOverlays();
  const q = useConversations();
  const { rename, remove } = useConversationActions();
  const [menu, setMenu] = useState<ConversationSummary | null>(null);
  const [title, setTitle] = useState("");

  const openMenu = (item: ConversationSummary) => {
    rename.reset();
    setTitle(item.title);
    setMenu(item);
  };

  async function onDelete(item: ConversationSummary) {
    setMenu(null);
    const ok = await confirm({
      title: "Delete chat?",
      message: `"${item.title}" and its messages will be deleted.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (ok) remove.mutate(item.id, { onError: (e) => toast({ message: e.message, tone: "error" }) });
  }

  return (
    <>
      <ScreenHeader title="AI Chat" />
      <DataList
        data={q.data ?? []}
        keyExtractor={(c) => c.id}
        isLoading={q.isLoading}
        isError={q.isError && !q.data}
        errorMessage={q.error?.message}
        onRetry={() => void q.refetch()}
        onRefresh={() => void q.refetch()}
        refreshing={q.isRefetching}
        emptyTitle="No chats yet"
        emptyHint="Ask the assistant to create, update or move tasks."
        header={
          <View style={{ padding: 16 }}>
            <Button title="New chat" onPress={() => router.push("/chat/new")} />
          </View>
        }
        renderItem={({ item }) => (
          <View style={{ flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.border }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/chat/${item.id}`)}
              onLongPress={() => openMenu(item)}
              style={{ flex: 1, gap: 2, paddingHorizontal: 16, paddingVertical: 12, minHeight: 56 }}
            >
              <Text numberOfLines={1} style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 16 }}>{item.title}</Text>
              <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>
                {new Date(item.updatedAt).toLocaleDateString()}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Options for ${item.title}`}
              onPress={() => openMenu(item)}
              style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center" }}
            >
              <Ellipsis size={20} color={colors.mutedForeground} />
            </Pressable>
          </View>
        )}
      />
      <BottomSheet visible={!!menu} onClose={() => setMenu(null)} title="Chat">
        <TextField label="Title" value={title} onChangeText={setTitle} maxLength={120} />
        <ErrorText>{rename.error?.message}</ErrorText>
        <Button
          title="Rename"
          busy={rename.isPending}
          disabled={!title.trim()}
          onPress={() => menu && rename.mutate({ id: menu.id, title: title.trim() }, { onSuccess: () => setMenu(null) })}
        />
        <Button title="Delete" variant="destructive" onPress={() => menu && void onDelete(menu)} />
      </BottomSheet>
    </>
  );
}
