import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { chainHasAdjustments, groupChainByYear } from "@/lib/finance/months";
import { formatMonth } from "@/lib/finance/month";

import { AccountFilter } from "~/components/finance/account-filter";
import { ExplainSheet } from "~/components/finance/explain-sheet";
import { Card, money } from "~/components/finance/parts";
import { ErrorState, SkeletonRows, EmptyState } from "~/components/ui/list";
import { useChain } from "~/lib/finance/use-months";
import { useTheme } from "~/theme/theme";

// Months chain: each month's remaining is carried forward into the next one above it.
export default function Months() {
  const { colors, font } = useTheme();
  const router = useRouter();
  const [account, setAccount] = useState<string | null>(null);
  const [explain, setExplain] = useState<`${number}-${string}` | null>(null);
  const q = useChain(account);
  const muted = { color: colors.mutedForeground, fontFamily: font.regular, fontSize: 12 };
  if (q.isLoading) return <SkeletonRows />;
  if (q.isError || !q.data) return <ErrorState onRetry={() => void q.refetch()} />;
  const groups = groupChainByYear(q.data.rows);
  const showAdj = chainHasAdjustments(q.data.rows);

  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <AccountFilter value={account} onChange={setAccount} />
      {q.data.fellBack ? <Text style={muted}>That account isn&apos;t available, so all accounts are shown.</Text> : null}
      {groups.length === 0 ? <EmptyState title="No months yet" hint="Add an account and a transaction to start the chain." /> : null}
      {groups.map((g) => (
        <Card key={g.year} title={String(g.year)}>
          <Text style={muted}>Income {money(g.incomeMinor)} · Spent {money(g.spentMinor)} · Net {money(g.netMinor, { sign: true })}</Text>
          {g.rows.map((r) => r.type === "gap" ? (
            <Text key={`gap-${r.from}`} style={muted}>
              {r.months === 1 ? formatMonth(r.to) : `${formatMonth(r.from)} – ${formatMonth(r.to)}`} · no activity · {money(r.carried)} carried through
            </Text>
          ) : (
            <Pressable
              key={r.summary.month} accessibilityRole="button"
              accessibilityLabel={`${formatMonth(r.summary.month)}, remaining ${money(r.summary.remaining)}. Open statement`}
              onPress={() => router.push({ pathname: "/finance/months/[month]", params: { month: r.summary.month, ...(account ? { account } : {}) } })}
              style={{ minHeight: 64, justifyContent: "center", gap: 2, borderTopWidth: 1, borderTopColor: colors.border }}
            >
              <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                <Text style={{ color: colors.foreground, fontFamily: font.bold }}>{formatMonth(r.summary.month)}{r.summary.isInProgress ? " · so far" : ""}</Text>
                <Text style={{ color: r.summary.isDeficit ? colors.destructive : colors.foreground, fontFamily: font.bold }}>{r.summary.isDeficit ? "Overspent " : ""}{money(r.summary.remaining)}</Text>
              </View>
              <Text style={muted}>Income {money(r.summary.income)} · Spent {money(r.summary.spent)}{showAdj && r.summary.adjustments ? ` · Adj ${money(r.summary.adjustments, { sign: true })}` : ""}</Text>
              <Pressable accessibilityRole="button" onPress={() => setExplain(r.summary.month)} hitSlop={8}>
                <Text style={{ color: colors.primary, fontFamily: font.medium, fontSize: 12 }}>Carried forward {money(r.summary.carriedForward)} · Explain</Text>
              </Pressable>
            </Pressable>
          ))}
        </Card>
      ))}
      <ExplainSheet month={explain} onClose={() => setExplain(null)} />
    </ScrollView>
  );
}
