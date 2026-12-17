import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";

import { formatMonth, isMonthKey } from "@/lib/finance/month";

import { AccountFilter } from "~/components/finance/account-filter";
import { ExplainSheet } from "~/components/finance/explain-sheet";
import { Card, Meter, money, Term } from "~/components/finance/parts";
import { TransactionRow } from "~/components/finance/transaction-row";
import { EmptyState, ErrorState, SkeletonRows } from "~/components/ui/list";
import { dayHeading } from "~/lib/finance/transactions";
import { useStatement } from "~/lib/finance/use-months";
import { useTheme } from "~/theme/theme";

// One month's statement: opening, every transaction with its running balance, per-day totals and the closing.
export default function Statement() {
  const { colors, font } = useTheme();
  const params = useLocalSearchParams<{ month: string; account?: string }>();
  const [account, setAccount] = useState<string | null>(params.account ?? null);
  const [explain, setExplain] = useState(false);
  const month = isMonthKey(params.month) ? params.month : null;
  const q = useStatement(month ?? "1970-01", account);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 };
  if (!month) return <EmptyState title="That month isn't valid" />;
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const { summary, statement } = q.data;

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: colors.foreground, fontFamily: font.bold, fontSize: 22 }}>{formatMonth(month)}</Text>
      <AccountFilter value={account} onChange={setAccount} />
      {!summary || !statement ? (
        <EmptyState title="No data this early" hint={q.data.start ? `Your history starts in ${formatMonth(q.data.start)}.` : "There is no history yet."} />
      ) : (
        <>
          <Card>
            <Term label="Carried forward" value={statement.opening} onPress={() => setExplain(true)} />
            <Text style={muted}>+ Income {money(statement.incomeMinor)} − Spent {money(statement.spentMinor)}{statement.adjustmentsMinor ? ` ± Adjustments ${money(statement.adjustmentsMinor, { sign: true })}` : ""}</Text>
            {account ? <Text style={muted}>Transfers in {money(statement.transfersInMinor)} · out {money(statement.transfersOutMinor)}</Text> : null}
            <Term label={summary.isDeficit ? "Overspent" : "Remaining"} value={statement.closing} negative={statement.closing < 0} big />
          </Card>

          {statement.categories.length ? (
            <Card title="Spent by category">
              {statement.categories.map((c) => (
                <View key={c.categoryId ?? "none"} style={{ gap: 2 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{c.icon ? `${c.icon} ` : ""}{c.name}</Text>
                    <Text style={{ color: colors.foreground, fontFamily: font.medium }}>{money(c.spentMinor)}</Text>
                  </View>
                  <Meter pct={c.sharePct} tone="neutral" label={`${c.name} share of spending`} caption={`${c.sharePct}% of spent`} />
                </View>
              ))}
            </Card>
          ) : null}

          {statement.days.length === 0 ? <EmptyState title="No transactions" hint="Nothing was entered this month." /> : statement.days.map((day) => (
            <Card key={day.date} title={dayHeading(day.date)}>
              <Text style={muted}>Net {money(day.netMinor, { sign: true })}{day.incomeMinor ? ` · Income ${money(day.incomeMinor)}` : ""}{day.spentMinor ? ` · Spent ${money(day.spentMinor)}` : ""}</Text>
              {day.items.map((it) => (
                <View key={it.row.id}>
                  <TransactionRow item={it.row} />
                  <Text style={{ ...muted, textAlign: "right" }}>Balance {money(it.balanceAfter)}</Text>
                </View>
              ))}
            </Card>
          ))}
        </>
      )}
      <ExplainSheet month={explain ? month : null} onClose={() => setExplain(false)} />
    </ScrollView>
  );
}
