import * as Notifications from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { AppState, Linking, Text } from "react-native";

import { DEFAULT_REMINDERS, type ReminderSettings } from "@/lib/preferences";
import { Choice, Section } from "~/components/ui/choice";
import { TimeField } from "~/components/ui/date-field";
import { Button } from "~/components/ui/form";
import { usePreferences, useUpdatePreferences } from "~/lib/preferences";
import { useTheme } from "~/theme/theme";

const ON_OFF = [{ value: "on", label: "On" }, { value: "off", label: "Off" }];

// Whether this phone lets the app notify; rechecked on return from system settings.
function usePermission() {
  const [permission, setPermission] = useState<{ granted: boolean; canAskAgain: boolean }>();
  const check = useCallback(() => void Notifications.getPermissionsAsync().then(setPermission), []);
  useEffect(() => {
    check();
    const sub = AppState.addEventListener("change", (state) => state === "active" && check());
    return () => sub.remove();
  }, [check]);
  const ask = async () => {
    if (permission?.canAskAgain) await Notifications.requestPermissionsAsync();
    else await Linking.openSettings();
    check();
  };
  return { blocked: permission ? !permission.granted : false, ask };
}

export function ReminderSettingsSection() {
  const { colors, font } = useTheme();
  const prefs = usePreferences();
  const update = useUpdatePreferences();
  const { blocked, ask } = usePermission();
  const r = prefs.data?.reminders ?? DEFAULT_REMINDERS;

  const set = <K extends keyof ReminderSettings>(key: K, change: Partial<ReminderSettings[K]>) =>
    update.mutate({ reminders: { [key]: { ...r[key], ...change } } });
  const toggle = (key: keyof ReminderSettings, label: string) => (
    <Choice label={label} value={r[key].enabled ? "on" : "off"} options={ON_OFF} onChange={(v) => set(key, { enabled: v === "on" })} />
  );

  return (
    <Section title="Reminders">
      {blocked ? (
        <>
          <Text style={{ color: colors.destructive, fontFamily: font.regular }}>
            Notifications are turned off for this app, so no reminder can show.
          </Text>
          <Button title="Allow notifications" variant="outline" onPress={() => void ask()} />
        </>
      ) : null}

      {toggle("tasks", "Task due dates")}
      {r.tasks.enabled ? <TimeField label="Task reminder time" value={r.tasks.time} onChange={(time) => set("tasks", { time })} /> : null}

      {toggle("payments", "Recurring payments")}
      {r.payments.enabled ? <TimeField label="Payment reminder time" value={r.payments.time} onChange={(time) => set("payments", { time })} /> : null}

      {toggle("water", "Water")}
      {r.water.enabled ? (
        <>
          <TimeField label="Water from" value={r.water.start} onChange={(start) => set("water", { start })} />
          <TimeField
            label="Water until"
            value={r.water.end}
            error={r.water.end < r.water.start ? "Pick a time after \"Water from\", or no reminder will show." : undefined}
            onChange={(end) => set("water", { end })}
          />
          <Choice
            label="Every"
            value={r.water.everyHours}
            options={[1, 2, 3, 4].map((h) => ({ value: h, label: `${h} h` }))}
            onChange={(everyHours) => set("water", { everyHours })}
          />
        </>
      ) : null}

      {toggle("quiet", "Quiet hours")}
      {r.quiet.enabled ? (
        <>
          <TimeField label="Quiet from" value={r.quiet.start} onChange={(start) => set("quiet", { start })} />
          <TimeField label="Quiet until" value={r.quiet.end} onChange={(end) => set("quiet", { end })} />
        </>
      ) : null}
    </Section>
  );
}
