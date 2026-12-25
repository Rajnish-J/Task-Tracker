import { memo, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

import type { ChatMessageView, ToolCallView, ToolSelectionView } from "@/lib/ai/chat-types";
import { replyPieces } from "@/lib/ai/client/messages";
import { formatToolSignature, toolMetaFor } from "@/lib/ai/tool-catalog";
import { useTheme } from "~/theme/theme";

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

function Selection({ selection }: { selection: ToolSelectionView }) {
  const { colors } = useTheme();
  return (
    <Row dot={colors.mutedForeground} title={`Selected ${selection.selected.length} of ${selection.total} tools — ${selection.reason}`}>
      {selection.selected.map((tool) => (
        <Text key={tool.name} style={{ color: colors.foreground, fontFamily: "monospace", fontSize: 11 }}>
          {tool.name} · {tool.category}
        </Text>
      ))}
    </Row>
  );
}

// Memoized: only the reply being streamed changes.
export const Message = memo(function Message({ message, streaming }: { message: ChatMessageView; streaming: boolean }) {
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
      {message.selection ? <Selection selection={message.selection} /> : null}
      {replyPieces(message).map((piece, index) =>
        piece.type === "tool" ? <ToolCall key={piece.call.id} call={piece.call} /> : <Markdown key={`text-${index}`} text={piece.text} />,
      )}
      {thinking ? <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>Thinking…</Text> : null}
      {note}
    </View>
  );
});
