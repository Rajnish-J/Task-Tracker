import { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { Pressable, Text, View } from "react-native";

import { clampDate, combine, futureTimeError, parseLocal, toDateString, toTimeString } from "~/lib/ui/datetime";
import { useTheme } from "~/theme/theme";

// Dates and times always use Android's system dialogs; there is no JS picker anywhere in the app.
type Shell = { label: string; text: string; placeholder: string; error?: string; onPress: () => void };

function Trigger({ label, text, placeholder, error, onPress }: Shell) {
  const { colors, font } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 14 }}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${text || placeholder}`}
        onPress={onPress}
        style={{ borderWidth: 1, borderColor: error ? colors.destructive : colors.input, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12, minHeight: 48, justifyContent: "center" }}
      >
        <Text style={{ color: text ? colors.foreground : colors.mutedForeground, fontFamily: font.regular, fontSize: 16 }}>{text || placeholder}</Text>
      </Pressable>
      {error ? <Text style={{ color: colors.destructive, fontFamily: font.regular, fontSize: 13 }}>{error}</Text> : null}
    </View>
  );
}

function pickDate(value: string, min: string | undefined, max: string | undefined, onPicked: (d: Date) => void) {
  DateTimePickerAndroid.open({
    mode: "date",
    value: parseLocal(value) ?? new Date(),
    minimumDate: min ? (parseLocal(min) ?? undefined) : undefined,
    maximumDate: max ? (parseLocal(max) ?? undefined) : undefined,
    onValueChange: (_e, d) => onPicked(d),
  });
}

function pickTime(value: string, onPicked: (d: Date) => void) {
  DateTimePickerAndroid.open({
    mode: "time",
    is24Hour: false,
    value: parseLocal(toDateString(new Date()), value || "00:00") ?? new Date(),
    onValueChange: (_e, d) => onPicked(d),
  });
}

/** YYYY-MM-DD value in local time. */
export function DateField({ label, value, onChange, min, max, error, placeholder = "Select date" }: {
  label: string; value: string; onChange: (v: string) => void; min?: string; max?: string; error?: string; placeholder?: string;
}) {
  return (
    <Trigger
      label={label} text={value} placeholder={placeholder} error={error}
      onPress={() => pickDate(value, min, max, (d) => onChange(clampDate(toDateString(d), min, max)))}
    />
  );
}

/** HH:mm value in local time. Pass `date` to block a future time on today. */
export function TimeField({ label, value, onChange, date, error, placeholder = "Select time" }: {
  label: string; value: string; onChange: (v: string) => void; date?: string; error?: string; placeholder?: string;
}) {
  const problem = error ?? (date && value ? futureTimeError(date, value) : null) ?? undefined;
  return (
    <Trigger
      label={label} text={value} placeholder={placeholder} error={problem}
      onPress={() => pickTime(value, (t) => onChange(toTimeString(t)))}
    />
  );
}

/** A date and time chosen one after the other, each in its own system dialog. */
export function DateTimeField({ label, date, time, onChange, min, max, error }: {
  label: string; date: string; time: string; onChange: (v: { date: string; time: string }) => void; min?: string; max?: string; error?: string;
}) {
  const problem = error ?? (date && time ? futureTimeError(date, time) : null) ?? undefined;
  return (
    <Trigger
      label={label} text={date && time ? `${date} ${time}` : ""} placeholder="Select date and time" error={problem}
      onPress={() =>
        pickDate(date, min, max, (d) =>
          pickTime(time, (t) => {
            const at = combine(d, t);
            onChange({ date: clampDate(toDateString(at), min, max), time: toTimeString(at) });
          }),
        )
      }
    />
  );
}
