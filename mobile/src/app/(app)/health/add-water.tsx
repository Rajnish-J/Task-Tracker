import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";

import { LogWhen } from "~/components/health/log-when";
import { Button } from "~/components/ui/form";
import { Section } from "~/components/ui/choice";
import { FormScroll, NumberField } from "~/components/ui/inputs";
import { useOverlays } from "~/components/ui/overlays";
import { ApiError, apiPost } from "~/lib/api/client";
import { WATER_PRESETS, waterPayload } from "~/lib/health/add";
import { hapticSave } from "~/lib/ui/haptics";
import { toDateString } from "~/lib/ui/datetime";
import { useTheme } from "~/theme/theme";

export default function AddWater() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const { toast } = useOverlays();
  const today = useMemo(() => toDateString(new Date()), []);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState("");
  const [custom, setCustom] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const add = useMutation({
    mutationFn: (ml: number) => apiPost<{ warning: boolean; dayTotalMl: number }>("/health/water", waterPayload(date, time, ml)),
    onSuccess: (r, ml) => {
      hapticSave();
      void qc.invalidateQueries({ queryKey: ["health"] });
      toast({ message: r.warning ? `Added ${ml} ml. That's a lot of water for one day.` : `Added ${ml} ml (${r.dayTotalMl} ml today)` });
      router.back();
    },
    onError: (e) => {
      if (e instanceof ApiError) setErrors(e.fieldErrors);
      toast({ message: e.message, tone: "error" });
    },
  });

  return (
    <FormScroll>
      <Section title="When">
        <LogWhen date={date} time={time} today={today} onDate={setDate} onTime={setTime} errors={errors} />
      </Section>
      <Section title="How much">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {WATER_PRESETS.map((ml) => (
            <View key={ml} style={{ width: "47%" }}>
              <Button title={`${ml} ml`} variant="outline" busy={add.isPending && add.variables === ml} disabled={add.isPending} onPress={() => add.mutate(ml)} />
            </View>
          ))}
        </View>
        <NumberField integer label="Custom amount (ml)" value={custom} onChange={setCustom} error={errors.amountMl} />
        <Button title="Add custom amount" disabled={!custom || add.isPending} onPress={() => add.mutate(Number(custom))} />
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular, fontSize: 13 }}>Amounts are in steps of 50 ml, up to 5,000 ml at once.</Text>
      </Section>
    </FormScroll>
  );
}
