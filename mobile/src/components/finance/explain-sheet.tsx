import { Text, View } from "react-native";

import { formatMonth, type MonthKey } from "@/lib/finance/month";

import { money } from "~/components/finance/parts";
import { BottomSheet } from "~/components/ui/overlays";
import { ErrorState, SkeletonRows } from "~/components/ui/list";
import { useCarryForward } from "~/lib/finance/use-months";
import { useTheme } from "~/theme/theme";

// "Where did this carried-forward come from?" — the previous month's equation, the opening balances that
// begin in this month and each account's share. The figures add up exactly, as on the web.
export function ExplainSheet({ month, onClose }: { month: MonthKey | null; onClose: () => void }) {
  const { colors, font } = useTheme();
  const q = useCarryForward(month);
  const d = q.data;
  const line = (label: string, value: number, bold?: boolean) => (
    <View key={label} style={{ flexDirection: "row", justifyContent: "space-between", minHeight: 28 }}>
      <Text style={{ color: bold ? colors.foreground : colors.mutedForeground, fontFamily: bold ? font.bold : font.regular, flex: 1 }}>{label}</Text>
      <Text style={{ color: colors.foreground, fontFamily: bold ? font.bold : font.medium }}>{money(value)}</Text>
    </View>
  );
  return (
    <BottomSheet visible={month !== null} onClose={onClose} title={month ? `Carried forward into ${formatMonth(month)}` : undefined}>
      {q.isLoading ? <SkeletonRows count={3} /> : q.isError ? <ErrorState onRetry={() => void q.refetch()} /> : !d ? (
        <Text style={{ color: colors.mutedForeground, fontFamily: font.regular }}>There is nothing carried into a month before your history starts.</Text>
      ) : (
        <>
          {d.previous ? (
            <View>
              <Text style={{ color: colors.foreground, fontFamily: font.bold }}>{formatMonth(d.previous.month)} closed with</Text>
              {line("Opening", d.previous.openingMinor)}
              {line("+ Income", d.previous.incomeMinor)}
              {line("− Spent", d.previous.spentMinor)}
              {d.previous.transfersNetMinor !== 0 ? line("± Transfers", d.previous.transfersNetMinor) : null}
              {d.previous.adjustmentsMinor !== 0 ? line("± Adjustments", d.previous.adjustmentsMinor) : null}
              {line("= Closing", d.previous.closingMinor, true)}
            </View>
          ) : null}
          {d.startingBalances.length ? (
            <View>
              <Text style={{ color: colors.foreground, fontFamily: font.bold }}>Opening balances starting this month</Text>
              {d.startingBalances.map((b) => line(b.accountName, b.amountMinor))}
              {line("Total", d.startingTotalMinor, true)}
            </View>
          ) : null}
          {d.adjustments.length ? (
            <View>
              <Text style={{ color: colors.foreground, fontFamily: font.bold }}>Balance adjustments in the month before</Text>
              {d.adjustments.map((a) => line(`${a.date} · ${a.accountName}`, a.amountMinor))}
            </View>
          ) : null}
          {d.accounts.length ? (
            <View>
              <Text style={{ color: colors.foreground, fontFamily: font.bold }}>By account</Text>
              {d.accounts.map((a) => line(`${a.name}${a.archived ? " (archived)" : ""}`, a.carriedMinor))}
            </View>
          ) : null}
          {line("Carried forward", d.carriedMinor, true)}
        </>
      )}
    </BottomSheet>
  );
}
