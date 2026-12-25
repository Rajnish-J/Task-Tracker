import { Fragment, memo, useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import type { ChatMessageView, ToolCallView } from "@/lib/ai/chat-types";
import { allowanceText, backupText, busyText, replyPieces, secondsLeft } from "@/lib/ai/client/messages";
import { formatToolSignature, toolMetaFor } from "@/lib/ai/tool-catalog";
import { useTheme } from "~/theme/theme";

import { ApprovalCard, type Decide } from "./approval-card";
import { Markdown } from "./markdown";

// A collapsible monospace row: one line closed, the detail open.
function Row({ dot, title, trailing, children }: { dot: string; title: string; trailing?: string; children: ReactNode }) {
  const { colors, font } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 }}
      >
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: dot }} />
        <Text numberOfLines={1} style={{ flex: 1, color: colors.mutedForeground, fontFamily: "monospace", fontSize: 12 }}>{title}</Text>
        {trailing ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 11 }}>{trailing}</Text> : null}
        <Text style={{ color: colors.mutedForeground }}>{open ? "▴" : "▾"}</Text>
      </Pressable>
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
  const small = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 } as const;
  return (
    <Row
      dot={call.state === "error" ? colors.destructive : call.state === "running" ? colors.primary : colors.mutedForeground}
      title={formatToolSignature(call.name, call.args)}
      trailing={call.state === "running" ? meta?.activity : undefined}
    >
      {meta ? <Text style={small}>{meta.blurb}</Text> : null}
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

// Memoized: only the reply being streamed changes.
export const Message = memo(function Message({ message, streaming, busy, onDecide }: {
  message: ChatMessageView;
  streaming: boolean;
  // A reply is being written in this chat.
  busy?: boolean;
  onDecide: Decide;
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
    </View>
  );
});
