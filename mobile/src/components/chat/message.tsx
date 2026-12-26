import * as Clipboard from "expo-clipboard";
import { Fragment, memo, useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Linking, Pressable, Text, View } from "react-native";
import { Check, CircleAlert, Clock, Copy, RotateCcw, type LucideIcon } from "lucide-react-native";

import type { ChatMessageView, ToolCallView } from "@/lib/ai/chat-types";
import { allowanceText, alreadyDoneText, backupText, busyText, replyPieces, secondsLeft } from "@/lib/ai/client/messages";
import { actionState, describeAction } from "@/lib/ai/action-text";
import { foundTasks } from "@/lib/ai/found-tasks";
import { toolMetaFor } from "@/lib/ai/tool-catalog";
import { API_URL } from "~/lib/api/client";
import { useTheme } from "~/theme/theme";

import { ApprovalCard, type Decide } from "./approval-card";
import { Markdown } from "./markdown";
import { TaskCards } from "./task-cards";

// A collapsible row: one line in plain words closed, the technical detail open.
function Row({ icon, title, failed, trailing, children }: { icon: ReactNode; title: string; failed: boolean; trailing?: ReactNode; children: ReactNode }) {
  const { colors, font } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 }}
        >
          {icon}
          <Text numberOfLines={1} style={{ flexShrink: 1, color: failed ? colors.destructive : colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>{title}</Text>
          <Text accessible={false} style={{ color: colors.mutedForeground }}>{open ? "▴" : "▾"}</Text>
        </Pressable>
        {trailing}
      </View>
      {open ? <View style={{ gap: 6, paddingBottom: 6 }}>{children}</View> : null}
    </View>
  );
}

function Pane({ label, note, children }: { label: string; note?: string; children: string }) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: colors.mutedForeground, fontFamily: font.medium, fontSize: 11 }}>
        {label.toUpperCase()}
        {note ? ` · ${note}` : ""}
      </Text>
      <Text selectable style={{ color: colors.foreground, fontFamily: "monospace", fontSize: 11, backgroundColor: colors.muted, padding: 8, borderRadius: 6 }}>{children}</Text>
    </View>
  );
}

function ToolCall({ call }: { call: ToolCallView }) {
  const { colors, font } = useTheme();
  const meta = toolMetaFor(call.name);
  const { text, path } = describeAction(call);
  const state = actionState(call);
  // A shape for each state, so that colour is not the only difference.
  const Icon = state === "Failed" ? CircleAlert : state === "Waiting for you" ? Clock : Check;
  const small = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 } as const;
  return (
    <Row
      icon={
        state === "Running" ? (
          <ActivityIndicator accessibilityLabel={state} size={14} color={colors.primary} />
        ) : (
          <Icon accessibilityLabel={state} size={14} color={state === "Failed" ? colors.destructive : colors.mutedForeground} />
        )
      }
      title={text}
      failed={state === "Failed"}
      trailing={
        path ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${text}`}
            // Boards live on the web app, as links in a reply do.
            onPress={() => void Linking.openURL(new URL(path, API_URL).toString())}
            hitSlop={8}
            style={{ minHeight: 36, justifyContent: "center", paddingHorizontal: 6 }}
          >
            <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 13 }}>Open</Text>
          </Pressable>
        ) : null
      }
    >
      <Text style={small}>{meta ? `${meta.blurb} (${call.name})` : call.name}</Text>
      {Object.keys(call.args).length ? (
        <Pane label="Arguments" note={call.argsTruncated ? "shortened" : undefined}>{JSON.stringify(call.args, null, 2)}</Pane>
      ) : null}
      {call.state === "running" ? (
        <Text style={small}>Running…</Text>
      ) : (
        <Pane
          label={call.state === "error" ? "Error" : "Result"}
          note={[call.durationMs !== null ? `${call.durationMs} ms` : null, call.resultTruncated ? "shortened" : null].filter(Boolean).join(" · ")}
        >
          {call.result || "No result recorded."}
        </Pane>
      )}
    </Row>
  );
}

function Found({ call }: { call: ToolCallView }) {
  const found = foundTasks(call);
  return found ? <TaskCards {...found} /> : null;
}

// Counts down a wait for a busy AI, then goes back to "Thinking…".
function Progress({ until, thinking }: { until?: number; thinking: boolean }) {
  const { colors, font } = useTheme();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [until]);

  const seconds = secondsLeft(until, now);
  if (!seconds && !thinking) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={{ color: colors.mutedForeground, fontFamily: font.regular }}>
      {seconds ? busyText(seconds) : "Thinking…"}
    </Text>
  );
}

function SmallButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const { colors, font } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      hitSlop={6}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 36, paddingRight: 8 }}
    >
      <Icon size={14} color={colors.mutedForeground} />
      <Text accessibilityLiveRegion="polite" style={{ color: colors.mutedForeground, fontFamily: font.medium, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function CopyButton({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy");
  useEffect(() => {
    if (label === "Copy") return;
    const timer = setTimeout(() => setLabel("Copy"), 2_000);
    return () => clearTimeout(timer);
  }, [label]);

  // As written: lists and tables stay readable as plain text.
  const copy = () =>
    Clipboard.setStringAsync(text).then(
      (copied) => setLabel(copied ? "Copied" : "Could not copy"),
      () => setLabel("Could not copy"),
    );
  return <SmallButton icon={label === "Copied" ? Check : Copy} label={label} onPress={() => void copy()} />;
}

// Offered where a reply stopped or failed. Says what will not run again.
function RetryRow({ message, onAgain }: { message: ChatMessageView; onAgain: () => void }) {
  const { colors, font } = useTheme();
  const done = alreadyDoneText(message);
  return (
    <View style={{ gap: 2 }}>
      {done ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{done}</Text> : null}
      <SmallButton icon={RotateCcw} label="Retry" onPress={onAgain} />
    </View>
  );
}

// Memoized: only the reply being streamed changes.
export const Message = memo(function Message({ message, streaming, busy, onDecide, onAgain }: {
  message: ChatMessageView;
  streaming: boolean;
  // A reply is being written in this chat.
  busy?: boolean;
  onDecide: Decide;
  // Given on the last message when its reply was cut short.
  onAgain?: () => void;
}) {
  const { colors, font } = useTheme();
  const outcome = message.error ?? (message.status === "stopped" ? "Stopped" : null);
  const note = outcome ? (
    <Text style={{ color: message.error ? colors.destructive : colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{outcome}</Text>
  ) : null;
  if (message.role === "user")
    return (
      <View style={{ alignSelf: "flex-end", alignItems: "flex-end", maxWidth: "85%", gap: 4 }}>
        <View style={{ backgroundColor: colors.primary, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Text selectable style={{ color: colors.primaryForeground, fontFamily: font.regular, fontSize: 15 }}>{message.text}</Text>
        </View>
        {note}
        {onAgain ? <RetryRow message={message} onAgain={onAgain} /> : null}
      </View>
    );
  const last = replyPieces(message).at(-1);
  const thinking = streaming && (!last || (last.type === "tool" && last.call.state !== "running"));
  return (
    <View style={{ gap: 4 }}>
      {replyPieces(message).map((piece, index) =>
        piece.type === "tool" ? (
          <Fragment key={piece.call.id}>
            <ToolCall call={piece.call} />
            <Found call={piece.call} />
            {piece.call.approval ? <ApprovalCard approval={piece.call.approval} disabled={!!busy} onDecide={onDecide} /> : null}
          </Fragment>
        ) : (
          <Markdown key={`text-${index}`} text={piece.text} />
        ),
      )}
      {streaming ? <Progress key={message.waitingUntil ?? 0} until={message.waitingUntil} thinking={thinking} /> : null}
      {message.answeredBy ? (
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{backupText(message.answeredBy)}</Text>
      ) : null}
      {message.allowance ? (
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 }}>{allowanceText(message.allowance)}</Text>
      ) : null}
      {note}
      {onAgain ? <RetryRow message={message} onAgain={onAgain} /> : null}
      {message.text && !streaming ? <CopyButton text={message.text} /> : null}
    </View>
  );
});
