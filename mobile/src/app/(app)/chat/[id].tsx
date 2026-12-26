import { useLocalSearchParams } from "expo-router";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CHAT_TEMPLATES } from "@/lib/ai/chat-templates";
import { wasCutShort } from "@/lib/ai/client/messages";
import { Composer } from "~/components/chat/composer";
import { Message } from "~/components/chat/message";
import { ScreenHeader } from "~/components/screen-header";
import { Button, ErrorText } from "~/components/ui/form";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useChatPreferences } from "~/lib/chat/preferences";
import { useChat } from "~/lib/chat/use-chat";
import { useTheme } from "~/theme/theme";

// How close to the bottom the view must be to keep following a streaming reply.
const SNAP_PX = 80;

// A conversation; `new` starts one.
export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors, font } = useTheme();
  const insets = useSafeAreaInsets();
  const { messages, saved, isLoading, isStreaming, error, send, again, stop, decide, retry } = useChat(id === "new" ? null : id);
  const { chat } = useChatPreferences();
  const [draft, setDraft] = useState("");
  const [atBottom, setAtBottom] = useState(true);
  const stuck = useRef(true);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async (text: string) => {
    stuck.current = true;
    if (await send(text, chat)) setDraft("");
  };

  const askAgain = useCallback(() => {
    stuck.current = true;
    again(chat);
  }, [again, chat]);

  return (
    <KeyboardAvoidingView style={{ flex: 1, paddingBottom: insets.bottom }} behavior="padding">
      <ScreenHeader title={saved.data?.conversation.title ?? (id === "new" ? "New chat" : "Chat")} />
      {isLoading && saved.isError ? (
        <ErrorState message={saved.error.message} onRetry={() => void saved.refetch()} />
      ) : isLoading ? (
        <SkeletonRows />
      ) : (
        <ScrollView
          ref={scroll}
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: 16, gap: 16, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={32}
          onScroll={({ nativeEvent: n }) => {
            stuck.current = n.contentSize.height - n.contentOffset.y - n.layoutMeasurement.height < SNAP_PX;
            setAtBottom(stuck.current);
          }}
          onContentSizeChange={() => stuck.current && scroll.current?.scrollToEnd({ animated: false })}
        >
          {messages.length === 0 ? (
            <View style={{ flex: 1, justifyContent: "center", gap: 8 }}>
              <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 24, textAlign: "center" }}>Ask anything</Text>
              <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, textAlign: "center", marginBottom: 8 }}>
                Manage your boards by describing what you want.
              </Text>
              {CHAT_TEMPLATES.map((t) => (
                <Button
                  key={t.label}
                  title={t.label}
                  variant="outline"
                  onPress={() => {
                    if (t.autoSend) void submit(t.prompt);
                    else {
                      setDraft(t.prompt);
                      input.current?.focus();
                    }
                  }}
                />
              ))}
            </View>
          ) : (
            messages.map((m, i) => (
              <Message
                key={m.id}
                message={m}
                streaming={isStreaming && i === messages.length - 1}
                busy={isStreaming && m.toolCalls.some((call) => call.approval)}
                onDecide={decide}
                onAgain={i === messages.length - 1 && !isStreaming && !retry && wasCutShort(m) ? askAgain : undefined}
              />
            ))
          )}
        </ScrollView>
      )}
      {!atBottom && messages.length > 0 ? (
        <View style={{ paddingHorizontal: 16 }}>
          <Button title="Jump to latest" variant="outline" onPress={() => { stuck.current = true; setAtBottom(true); scroll.current?.scrollToEnd(); }} />
        </View>
      ) : null}
      {error && !messages.some((m) => m.error === error) ? <View style={{ paddingHorizontal: 16, paddingVertical: 4 }}><ErrorText>{error}</ErrorText></View> : null}
      {retry ? (
        <View style={{ paddingHorizontal: 16 }}>
          <Button title="Retry" variant="outline" onPress={() => void retry()} />
        </View>
      ) : null}
      <Composer
        draft={draft}
        onDraft={setDraft}
        onSend={() => void submit(draft)}
        onStop={stop}
        isStreaming={isStreaming}
        disabled={isLoading}
        inputRef={input}
      />
    </KeyboardAvoidingView>
  );
}
