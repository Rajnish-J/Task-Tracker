import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Text } from "react-native";

import { Button, ErrorText } from "~/components/ui/form";
import { Section } from "~/components/ui/choice";
import { FormScroll, TextField } from "~/components/ui/inputs";
import { useOverlays } from "~/components/ui/overlays";
import { apiPost } from "~/lib/api/client";
import { hapticSave } from "~/lib/ui/haptics";
import { useTheme } from "~/theme/theme";
import type { FoodImportPreview } from "@/lib/health/food-import-form";

// Two steps, as on the web: preview writes nothing; import re-sends the same data with the preview's hash.
function form(payload: string, hash?: string) {
  const f = new FormData();
  f.append("payload", payload);
  f.append("fileName", "pasted data");
  if (hash) f.append("payloadHash", hash);
  return f;
}

export default function FoodImport() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const [payload, setPayload] = useState("");
  const [preview, setPreview] = useState<FoodImportPreview | null>(null);
  const [error, setError] = useState("");

  const run = useMutation({
    mutationFn: () => apiPost<FoodImportPreview>("/health/foods/import/preview", form(payload)),
    onSuccess: (p) => { setPreview(p); setError(""); },
    onError: (e) => { setPreview(null); setError(e.message); },
  });
  const commit = useMutation({
    mutationFn: () => apiPost<{ inserted?: number; updated?: number }>("/health/foods/import/commit", form(payload, preview?.payloadHash)),
    onSuccess: () => { hapticSave(); void qc.invalidateQueries({ queryKey: ["health"] }); toast({ message: "Foods imported" }); router.back(); },
    onError: (e) => toast({ message: e.message, tone: "error" }),
  });

  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 };
  const s = preview?.summary;
  return (
    <FormScroll>
      <Section title="Import foods">
        <Text style={muted}>Paste CSV or JSON food data. The first line of a CSV names the columns (name, calories, protein, carbs, fat…).</Text>
        <TextField label="Food data" value={payload} onChangeText={(t) => { setPayload(t); setPreview(null); }} multiline />
        <ErrorText>{error}</ErrorText>
        <Button title="Preview" variant="outline" busy={run.isPending} disabled={!payload.trim()} onPress={() => run.mutate()} />
      </Section>
      {preview && s ? (
        <Section title="Preview">
          <Text style={muted}>{s.totalRows} rows · {s.validRows} will be imported · {s.errorRows} with errors · {s.warningRows} warnings</Text>
          {preview.rows.map((r) => (
            <Text key={r.row} style={{ color: r.status === "warning" ? colors.destructive : colors.foreground, fontFamily: font.regular }}>
              {r.name}{r.brand ? ` (${r.brand})` : ""} · {Math.round(r.calories)} kcal
            </Text>
          ))}
          {preview.errors.slice(0, 10).map((e, i) => <ErrorText key={i}>Row {e.row}: {e.message}</ErrorText>)}
          <Button title={`Import ${s.validRows} foods`} busy={commit.isPending} disabled={s.validRows === 0} onPress={() => commit.mutate()} />
        </Section>
      ) : null}
    </FormScroll>
  );
}
