import { useQuery } from "@tanstack/react-query";
import { Pressable, Text } from "react-native";

import { CHAT_PROVIDERS, MODEL_CATALOG, formatContextWindow, type ChatProviderId } from "@/lib/ai/model-catalog";
import { BottomSheet } from "~/components/ui/overlays";
import { chatApi } from "~/lib/api/client";
import { useTheme } from "~/theme/theme";

const price = (usd: number) => `$${usd.toFixed(3).replace(/\.?0+$/, "")}/1M`;

export function ModelSheet({ visible, onClose, model, onChange }: { visible: boolean; onClose: () => void; model: string; onChange: (id: string) => void }) {
  const { colors, font } = useTheme();
  const status = useQuery({ queryKey: ["chat-status"], queryFn: () => chatApi<{ configured: boolean; providers?: Record<ChatProviderId, boolean> }>("/status"), enabled: visible });
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 } as const;
  // A server from before Gemini reports only Groq's key.
  const ready = status.data ? (status.data.providers ?? { groq: status.data.configured, gemini: false }) : null;
  const missing = ready ? (Object.keys(CHAT_PROVIDERS) as ChatProviderId[]).filter((id) => !ready[id]) : [];
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Model">
      {missing.map((id) => (
        <Text key={id} style={{ color: colors.destructive, fontFamily: font.medium }}>The server has no {CHAT_PROVIDERS[id].name} API key — set {CHAT_PROVIDERS[id].envKey}.</Text>
      ))}
      {MODEL_CATALOG.map((m) => (
        <Pressable
          key={m.id}
          accessibilityRole="radio"
          accessibilityState={{ checked: m.id === model }}
          onPress={() => { onChange(m.id); onClose(); }}
          style={{ gap: 4, padding: 12, borderRadius: 10, borderWidth: 1, borderColor: m.id === model ? colors.primary : colors.border }}
        >
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 16 }}>{m.label}</Text>
          <Text style={{ color: colors.foreground, fontFamily: font.regular, fontSize: 13 }}>{m.description}</Text>
          <Text style={muted}>
            {m.provider} · {formatContextWindow(m.contextWindow)} · {m.freeTier ? "free tier · paid list price " : ""}in {price(m.inputPricePerMTok)} · out {price(m.outputPricePerMTok)}
          </Text>
          {m.notice ? <Text style={muted}>{m.notice}</Text> : null}
          {m.supportsTools ? null : (
            <Text style={[muted, { color: colors.destructive }]}>Cannot use board tools — it can answer questions but not change anything.</Text>
          )}
        </Pressable>
      ))}
      <Text style={muted}>List prices as of {Object.values(CHAT_PROVIDERS).map((p) => `${p.pricesAsOf} (${p.name})`).join(", ")}.</Text>
    </BottomSheet>
  );
}
