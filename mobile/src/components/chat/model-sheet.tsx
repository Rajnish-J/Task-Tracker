import { useQuery } from "@tanstack/react-query";
import { Pressable, Text } from "react-native";

import { MODEL_CATALOG, PRICES_AS_OF } from "@/lib/ai/model-catalog";
import { BottomSheet } from "~/components/ui/overlays";
import { chatApi } from "~/lib/api/client";
import { useTheme } from "~/theme/theme";

const price = (usd: number) => `$${usd.toFixed(3).replace(/\.?0+$/, "")}/1M`;

export function ModelSheet({ visible, onClose, model, onChange }: { visible: boolean; onClose: () => void; model: string; onChange: (id: string) => void }) {
  const { colors, font } = useTheme();
  const status = useQuery({ queryKey: ["chat-status"], queryFn: () => chatApi<{ configured: boolean }>("/status"), enabled: visible });
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 } as const;
  return (
    <BottomSheet visible={visible} onClose={onClose} title="Model">
      {status.data && !status.data.configured ? (
        <Text style={{ color: colors.destructive, fontFamily: font.medium }}>The server has no API key — set GROQ_API_KEY.</Text>
      ) : null}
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
            {m.provider} · {Math.round(m.contextWindow / 1024)}K context · in {price(m.inputPricePerMTok)} · out {price(m.outputPricePerMTok)}
          </Text>
          {m.supportsTools ? null : (
            <Text style={[muted, { color: colors.destructive }]}>Cannot use board tools — it can answer questions but not change anything.</Text>
          )}
        </Pressable>
      ))}
      <Text style={muted}>List prices as of {PRICES_AS_OF}.</Text>
    </BottomSheet>
  );
}
