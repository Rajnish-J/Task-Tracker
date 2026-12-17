import { useState } from "react";
import { Pressable, Text, View } from "react-native";

import { addMonths, compareMonths, FINANCE_MIN_YEAR, formatMonth, monthName, monthYear, toMonthKey } from "@/lib/finance/month";

import { BottomSheet } from "~/components/ui/overlays";
import { useFinanceMonth } from "~/lib/finance/month-context";
import { useTheme } from "~/theme/theme";

// ‹ Nov 2026 › : the selected month for the month-scoped screens. Never past the current month.
export function MonthBar() {
  const { colors, font } = useTheme();
  const { month, setMonth, thisMonth } = useFinanceMonth();
  const [open, setOpen] = useState(false);
  const [year, setYear] = useState(monthYear(month).year);
  const prev = addMonths(month, -1);
  const next = addMonths(month, 1);
  const hasPrev = monthYear(prev).year >= FINANCE_MIN_YEAR;
  const hasNext = compareMonths(next, thisMonth) <= 0;
  const thisYear = monthYear(thisMonth).year;
  const arrow = (label: string, glyph: string, off: boolean, to: typeof month) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={off} onPress={() => setMonth(to)} style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", opacity: off ? 0.3 : 1 }}>
      <Text style={{ color: colors.foreground, fontFamily: font.medium, fontSize: 24 }}>{glyph}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      {arrow(`Previous month, ${formatMonth(prev)}`, "‹", !hasPrev, prev)}
      <Pressable
        accessibilityRole="button" accessibilityLabel={`Selected month: ${formatMonth(month)}. Choose a month`}
        onPress={() => { setYear(monthYear(month).year); setOpen(true); }} style={{ minHeight: 48, justifyContent: "center", paddingHorizontal: 12 }}
      >
        <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17 }}>{formatMonth(month)}</Text>
      </Pressable>
      {arrow(`Next month, ${formatMonth(next)}`, "›", !hasNext, next)}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title="Choose a month">
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Previous year" disabled={year <= FINANCE_MIN_YEAR} onPress={() => setYear(year - 1)} style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.foreground, fontSize: 22 }}>‹</Text>
          </Pressable>
          <Text style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 17 }}>{year}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Next year" disabled={year >= thisYear} onPress={() => setYear(year + 1)} style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center", opacity: year >= thisYear ? 0.3 : 1 }}>
            <Text style={{ color: colors.foreground, fontSize: 22 }}>›</Text>
          </Pressable>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {Array.from({ length: 12 }, (_, i) => {
            const key = toMonthKey(year, i + 1);
            const future = compareMonths(key, thisMonth) > 0;
            const on = key === month;
            return (
              <Pressable
                key={key} accessibilityRole="radio" accessibilityState={{ checked: on, disabled: future }} disabled={future}
                onPress={() => { setMonth(key); setOpen(false); }}
                style={{ width: "23%", minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: on ? colors.primary : colors.border, backgroundColor: on ? colors.primary : "transparent", opacity: future ? 0.3 : 1 }}
              >
                <Text style={{ color: on ? colors.primaryForeground : colors.foreground, fontFamily: font.medium }}>{monthName(i + 1)}</Text>
              </Pressable>
            );
          })}
        </View>
        {month !== thisMonth ? (
          <Pressable accessibilityRole="button" onPress={() => { setMonth(thisMonth); setOpen(false); }} style={{ minHeight: 48, alignItems: "center", justifyContent: "center" }}>
            <Text style={{ color: colors.primary, fontFamily: font.medium }}>This month</Text>
          </Pressable>
        ) : null}
      </BottomSheet>
    </View>
  );
}
